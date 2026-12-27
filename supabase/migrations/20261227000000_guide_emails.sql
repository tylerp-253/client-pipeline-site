-- The emails that follow the $27 guide, on days 1, 2, 3 and 5 after it's bought.
-- Day 0 is the delivery email. Only the server reads or writes any of this.

-- One row of settings. Nothing is sent to buyers until "live" is true, and that
-- needs a mailing address, because US marketing email must show one.
-- Addresses in "test_emails" (lowercase) get the sequence even when it's off,
-- one email per hourly run instead of one per day.
create table public.guide_email_settings (
  id              boolean primary key default true check (id),
  live            boolean not null default false,
  test_emails     text[] not null default '{}',
  mailing_address text,
  check (not live or coalesce(btrim(mailing_address), '') <> '')
);
insert into public.guide_email_settings default values;

-- One row per person, however many times they buy. The id is also the secret in
-- their unsubscribe link.
create table public.guide_email_people (
  id              uuid primary key default gen_random_uuid(),
  email           text not null unique check (email = lower(email)),
  session_id      text not null,
  first_name      text,
  started_at      timestamptz not null default now(),
  subscribed_at   timestamptz,
  unsubscribed_at timestamptz
);

-- The primary key is what stops anyone getting the same email twice.
create table public.guide_email_sends (
  person_id uuid not null references public.guide_email_people (id) on delete cascade,
  day       smallint not null check (day in (1, 2, 3, 5)),
  sent_at   timestamptz not null default now(),
  skipped   boolean not null default false,
  primary key (person_id, day)
);

alter table public.guide_email_settings enable row level security;
alter table public.guide_email_people enable row level security;
alter table public.guide_email_sends enable row level security;
revoke all on public.guide_email_settings, public.guide_email_people, public.guide_email_sends from anon, authenticated;
grant all on public.guide_email_settings, public.guide_email_people, public.guide_email_sends to service_role;

-- Starts the sequence for a paid order. Returns the person, or nothing when the
-- sequence is off for them, they've unsubscribed, or an earlier order started it.
create function public.guide_email_start(p_session text)
returns table (person_id uuid, address text)
language plpgsql security definer set search_path = '' as $$
declare
  o public.guide_orders;
  s public.guide_email_settings;
  buyer text;
begin
  select * into o from public.guide_orders g where g.session_id = p_session and g.paid_at is not null;
  buyer := lower(btrim(o.paid_email));
  if coalesce(buyer, '') = '' then return; end if;
  select * into s from public.guide_email_settings;
  if not (s.live or buyer = any (s.test_emails)) then return; end if;

  insert into public.guide_email_people (email, session_id, first_name)
  values (buyer, p_session, nullif(btrim(o.first_name), ''))
  on conflict (email) do nothing;

  return query
    select p.id, s.mailing_address from public.guide_email_people p
    where p.email = buyer and p.session_id = p_session and p.unsubscribed_at is null;
end $$;

-- Hands out the emails that are due now and marks them sent in the same step, so
-- two runs at once can't both send one. The caller deletes the mark if sending fails.
create function public.guide_email_claim(p_limit integer default 50)
returns table (person_id uuid, email text, first_name text, day smallint, address text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  -- Anyone with a plan, or free access, is done for good. They may have signed up
  -- with the address on the sales page rather than the one they paid with.
  update public.guide_email_people p set subscribed_at = now()
  where p.subscribed_at is null and exists (
    select 1 from public.profiles f
    where lower(f.email) in (p.email, (select lower(o.email) from public.guide_orders o where o.session_id = p.session_id))
      and (f.comped or f.subscription_status in ('active', 'trialing', 'past_due')));

  return query
  with person as (
    select p.*, s.mailing_address, p.email = any (s.test_emails) as test,
      coalesce((select max(x.day) from public.guide_email_sends x where x.person_id = p.id), 0) as last_day,
      (select max(x.sent_at) from public.guide_email_sends x where x.person_id = p.id and not x.skipped) as last_sent
    from public.guide_email_people p cross join public.guide_email_settings s
    where p.unsubscribed_at is null and p.subscribed_at is null
      and p.started_at > now() - interval '14 days' -- a long pause never revives old buyers
      and (s.live or p.email = any (s.test_emails))
  ), due as (
    select p.*, n.day as next_day,
      -- Day 3 offers the free idea, so skip it for people who already have theirs.
      n.day = 3 and exists (
        select 1 from public.free_ideas i join public.profiles f on f.id = i.user_id
        where i.done_at is not null
          and lower(f.email) in (p.email, (select lower(o.email) from public.guide_orders o where o.session_id = p.session_id))
      ) as skip
    from person p
    cross join lateral (select min(d)::smallint as day from unnest(array[1, 2, 3, 5]) d where d > p.last_day) n
    where n.day is not null and (p.test or (
      p.started_at <= now() - make_interval(days => n.day)
      and (p.last_sent is null or p.last_sent <= now() - interval '20 hours'))) -- never bunch up after an outage
    order by p.started_at
    limit p_limit
  ), claimed as (
    insert into public.guide_email_sends (person_id, day, skipped)
    select d.id, d.next_day, d.skip from due d
    on conflict do nothing
    returning person_id, day, skipped
  )
  select d.id, d.email, d.first_name, c.day, d.mailing_address
  from claimed c join due d on d.id = c.person_id
  where not c.skipped;
end $$;

revoke all on function public.guide_email_start(text), public.guide_email_claim(integer) from public, anon, authenticated;
grant execute on function public.guide_email_start(text), public.guide_email_claim(integer) to service_role;

-- Every hour, ask the playbook function to send what's due. The call carries no
-- secret: all anyone can do with it is send an email that was already due.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('guide-emails', '7 * * * *', $$
  select net.http_post(
    url := 'https://crqqgisgxlyrwfuayuod.supabase.co/functions/v1/playbook',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := '{"action": "send_due"}'::jsonb,
    timeout_milliseconds := 60000
  );
$$);
