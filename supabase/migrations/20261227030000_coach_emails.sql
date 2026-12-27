-- The weekday "who's due" reminder and the Friday coach note.

-- Who wants which email, and where they are, so it lands in their morning.
create table public.email_settings (
  user_id           uuid primary key references public.profiles (id) on delete cascade,
  daily             boolean not null default true,
  friday            boolean not null default true,
  timezone          text not null default 'America/Los_Angeles' check (timezone ~ '^[A-Za-z0-9_+/-]{1,64}$'),
  unsubscribe_token uuid not null default gen_random_uuid() unique,
  last_daily        date,  -- their local date, so each email goes out once a day at most
  last_friday       date,
  created_at        timestamptz not null default now()
);
alter table public.email_settings enable row level security;
revoke all on public.email_settings from anon, authenticated;
grant select (user_id, daily, friday, timezone) on public.email_settings to authenticated;
grant update (daily, friday, timezone) on public.email_settings to authenticated;
grant all on public.email_settings to service_role;
create policy "Own email settings: read" on public.email_settings for select to authenticated using (user_id = (select auth.uid()));
create policy "Own email settings: change" on public.email_settings for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function private.add_email_settings() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.email_settings (user_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;
revoke execute on function private.add_email_settings() from public, anon, authenticated;
create trigger profiles_email_settings after insert on public.profiles for each row execute function private.add_email_settings();
insert into public.email_settings (user_id) select id from public.profiles on conflict do nothing;

-- One row per run. The scheduler writes it, and the email function has to claim it
-- before it sends anything, so nobody else can set off the emails.
create table public.email_runs (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null default 'hourly' check (kind in ('hourly', 'sample')),
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  result     jsonb
);
alter table public.email_runs enable row level security;
revoke all on public.email_runs from anon, authenticated;
grant all on public.email_runs to service_role;
