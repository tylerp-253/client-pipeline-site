-- The $27 guide: who started checkout, who paid, and who has been emailed.
-- Only the server reads or writes this.
create table public.guide_orders (
  id          uuid primary key default gen_random_uuid(),
  first_name  text check (char_length(first_name) <= 80),
  email       text check (char_length(email) <= 200),
  created_at  timestamptz not null default now(),
  session_id  text unique,
  paid_at     timestamptz,
  paid_email  text,
  emailed_at  timestamptz
);
alter table public.guide_orders enable row level security;
revoke all on public.guide_orders from anon, authenticated;
grant all on public.guide_orders to service_role;

-- A private home for the PDFs. Buyers get short-lived links from the playbook function.
insert into storage.buckets (id, name, public) values ('guides', 'guides', false)
on conflict (id) do nothing;
