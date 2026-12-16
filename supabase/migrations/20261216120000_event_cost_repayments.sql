-- Repaying people who paid event costs out of their own pocket, in parts.
--
-- A cost on an event's budget (community_expenses) can say who paid it
-- (paid_by, 20261213120000_event_cost_payroll.sql). Until now that person
-- was repaid in one go through a payroll claim. This records every
-- repayment made to them directly: how much, on which day, how (bank, UPI,
-- cash) and its reference, so each rupee owed and repaid can be shown to the
-- auditor.
--
-- A repayment is spread over the person's oldest unpaid costs first
-- (community_repayment_lines). A cost fully covered is marked paid; one
-- partly covered stays owed for the rest, and its payroll claim (if any)
-- drops to what's still owed. Anything beyond what they're owed is kept as
-- an advance. Needs 20261213120000_event_cost_payroll.sql. Safe to run again.

create table if not exists public.community_repayments (
  id uuid primary key default gen_random_uuid(),
  person_email text not null
    references public.team_people (email) on update cascade on delete restrict,
  amount numeric(12, 2) not null check (amount > 0),
  currency text not null default 'INR',
  paid_on date not null,
  method text not null default 'bank'
    check (method in ('bank', 'upi', 'cash', 'card', 'other')),
  reference text not null default '',
  notes text not null default '',
  created_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists community_repayments_by_person
  on public.community_repayments (person_email, paid_on desc);

create table if not exists public.community_repayment_lines (
  id uuid primary key default gen_random_uuid(),
  repayment_id uuid not null
    references public.community_repayments (id) on delete cascade,
  expense_id uuid not null
    references public.community_expenses (id) on delete restrict,
  amount numeric(12, 2) not null check (amount > 0),
  created_at timestamptz not null default now()
);

create index if not exists community_repayment_lines_by_expense
  on public.community_repayment_lines (expense_id);
create index if not exists community_repayment_lines_by_repayment
  on public.community_repayment_lines (repayment_id);

-- Access: the site's server key only, like the other community tables.
alter table public.community_repayments enable row level security;
alter table public.community_repayment_lines enable row level security;
grant select, insert, update, delete on public.community_repayments to service_role;
grant select, insert, update, delete on public.community_repayment_lines to service_role;
revoke all on public.community_repayments from anon, authenticated;
revoke all on public.community_repayment_lines from anon, authenticated;
