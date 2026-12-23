-- Setup now researches the company and invents the value idea, prospects are
-- real people, and outreach is a sequence across email, LinkedIn and phone.

alter table public.workspaces
  -- What the app learned about the company: offers, customer types, proof, sources.
  add column brief     jsonb check (brief is null or octet_length(brief::text) <= 40000),
  -- The value ideas it came up with. The chosen one is copied into "asset".
  add column plays     jsonb check (plays is null or octet_length(plays::text) <= 40000),
  -- The ideal client turned into search filters, kept so each search doesn't redo it.
  add column targeting jsonb check (targeting is null or octet_length(targeting::text) <= 8000);

alter table public.prospects
  add column linkedin    text not null default '' check (char_length(linkedin) <= 500),
  add column email_grade text not null default '' check (email_grade in ('', 'A', 'B', 'C', 'D', 'E', 'F')),
  -- Public work details about the contact and their company.
  add column person      jsonb check (person is null or octet_length(person::text) <= 6000),
  -- Every touch, in order: {channel, day, subject, body, sentAt}. Older
  -- prospects keep their three emails in "emails" and are read from there.
  add column sequence    jsonb check (sequence is null or octet_length(sequence::text) <= 40000);
