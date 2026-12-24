-- Three plans: work the list you have, get new people too, or do it with a group.
alter table public.profiles drop constraint if exists profiles_plan_check;
alter table public.profiles add constraint profiles_plan_check check (plan in ('app', 'leads', 'coaching'));

-- How the agency already knows someone, and what happened last time, so the
-- outreach can pick the conversation back up instead of starting cold.
alter table public.prospects
  add column knows   text not null default '' check (knows in ('', 'past_client', 'proposal', 'talked', 'met', 'partner', 'client')),
  add column history text not null default '' check (char_length(history) <= 1000);
