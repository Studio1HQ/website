-- The bill for a community cost as a file (PDF or photo) instead of a Drive
-- link. The file lives in the private team-files bucket under bills/, and is
-- only served through the dashboard (/community/budget/bill/<id>) to
-- community managers. receipt_url stays for the links added before this.
-- Safe to run again.

alter table public.community_expenses
  add column if not exists receipt_path text,
  add column if not exists receipt_name text;
