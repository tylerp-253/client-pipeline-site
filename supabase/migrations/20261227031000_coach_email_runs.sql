-- Starts a run of the coach emails: writes it down, then calls the function with its id.
-- The schedule itself is one line, in SETUP.md, because it needs this project's own address.
create or replace function private.start_email_run(function_url text, run_kind text default 'hourly') returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  run uuid;
begin
  delete from public.email_runs where created_at < now() - interval '30 days';
  insert into public.email_runs (kind) values (run_kind) returning id into run;
  perform net.http_post(url := function_url, body := jsonb_build_object('run', run), timeout_milliseconds := 150000);
  return run;
end;
$$;
revoke execute on function private.start_email_run(text, text) from public, anon, authenticated;
