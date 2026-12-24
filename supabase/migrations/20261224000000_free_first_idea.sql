-- One free idea per person, before approval or payment. Only the server
-- writes here, so the limit can't be reset from the browser.

create table public.free_ideas (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  workspace_id uuid references public.workspaces (id) on delete set null,
  brief_tries  integer not null default 0,
  idea_tries   integer not null default 0,
  matches      jsonb check (matches is null or octet_length(matches::text) <= 4000),
  done_at      timestamptz,
  created_at   timestamptz not null default now()
);

alter table public.free_ideas enable row level security;
create policy "Read own free idea" on public.free_ideas for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.free_ideas from anon, authenticated;
grant select on public.free_ideas to authenticated;

-- How many free ideas everyone has used today, so a busy day can't run up the bill.
create table public.free_idea_days (
  day   date primary key default (now() at time zone 'utc')::date,
  count integer not null default 0
);
alter table public.free_idea_days enable row level security;
revoke all on public.free_idea_days from anon, authenticated;

-- Says whether this person may run a step of their one free idea.
-- 'ok', 'used' (they've had it), 'tries' (too many failed attempts) or 'busy' (today's total is used up).
create or replace function public.claim_free_idea(p_user uuid, p_step text, p_daily integer)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.free_ideas;
  today integer;
begin
  insert into public.free_ideas (user_id) values (p_user) on conflict (user_id) do nothing;
  select * into r from public.free_ideas where user_id = p_user for update;
  if r.done_at is not null then return 'used'; end if;
  if p_step = 'brief' then
    if r.brief_tries >= 3 then return 'tries'; end if;
    insert into public.free_idea_days as d (day, count) values ((now() at time zone 'utc')::date, 1)
      on conflict (day) do update set count = d.count + 1 returning d.count into today;
    if today > p_daily then return 'busy'; end if;
    update public.free_ideas set brief_tries = brief_tries + 1 where user_id = p_user;
    return 'ok';
  elsif p_step = 'idea' then
    if r.idea_tries >= 3 then return 'tries'; end if;
    update public.free_ideas set idea_tries = idea_tries + 1 where user_id = p_user;
    return 'ok';
  end if;
  raise exception 'Unknown step %', p_step using errcode = '22023';
end;
$$;
revoke execute on function public.claim_free_idea(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.claim_free_idea(uuid, text, integer) to service_role;
