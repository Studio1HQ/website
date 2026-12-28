-- Clients: why one is paused and until when, and which finished tasks have
-- been looked at.
--
--   client_accounts.paused_until    the day a paused client is due back
--   client_accounts.status_note     one or two lines on why ("Budget on hold")
--   team_tasks.client_checked_at    a client manager looked at this finished
--                                   task and said it isn't a piece for the
--                                   client (a meeting, planning). Tasks added
--                                   as a piece use deliverable_id instead.
--   team_tasks.client_checked_by    who said so
--
-- The dashboard works before this has run: pausing then saves the status
-- alone, and "Leave out" on the finished tasks says what to run.
-- Only adds columns; safe to run again.

alter table public.client_accounts
  add column if not exists paused_until date,
  add column if not exists status_note text not null default '';

alter table public.team_tasks
  add column if not exists client_checked_at timestamptz,
  add column if not exists client_checked_by text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'client_accounts_status_note_length') then
    alter table public.client_accounts
      add constraint client_accounts_status_note_length check (length(status_note) <= 300);
  end if;
end $$;

-- The Clients pages read finished client tasks nobody has looked at yet.
create index if not exists team_tasks_client_done
  on public.team_tasks (engagement_id, done_on)
  where status = 'done' and engagement_id is not null;

notify pgrst, 'reload schema';
