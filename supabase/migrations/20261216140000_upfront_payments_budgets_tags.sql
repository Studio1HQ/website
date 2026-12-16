-- Upfront payments, payroll-paid settlements, tags and monthly budgets for
-- community spend. Needs 20261213120000_event_cost_payroll.sql and
-- 20261216120000_event_cost_repayments.sql first. Safe to run again.
--
-- community_repayments becomes the log of every payment to a person for
-- community spend:
--   kind    'advance'   money given upfront, before it's spent
--           'repayment' money paid back for costs they already paid
--   status  'requested' asked for (e.g. "January needs ₹20,000"), not paid yet
--           'scheduled' added to a payroll month, paid when that payslip goes out
--           'paid'      paid (directly, or by the payslip)
--           'rejected'  a request that won't be paid
-- Each is tagged: an event, the month it's for, a purpose and free tags.
-- Paid money is spread over the person's costs, oldest first (an event's
-- costs only, when it's tagged with one); what isn't used yet is their
-- advance, and the costs they add later use it up.

alter table public.community_repayments
  add column if not exists kind text not null default 'repayment',
  add column if not exists status text not null default 'paid',
  add column if not exists event_id uuid references public.community_events (id) on delete set null,
  add column if not exists for_month text,
  add column if not exists purpose text not null default '',
  add column if not exists tags text[] not null default '{}',
  add column if not exists payroll_month date,
  add column if not exists requested_by text not null default '',
  add column if not exists decided_by text not null default '',
  add column if not exists decided_at timestamptz;

alter table public.community_repayments alter column paid_on drop not null;

alter table public.community_repayments drop constraint if exists community_repayments_kind_check;
alter table public.community_repayments
  add constraint community_repayments_kind_check check (kind in ('advance', 'repayment'));
alter table public.community_repayments drop constraint if exists community_repayments_status_check;
alter table public.community_repayments
  add constraint community_repayments_status_check
    check (status in ('requested', 'scheduled', 'paid', 'rejected'));
alter table public.community_repayments drop constraint if exists community_repayments_method_check;
alter table public.community_repayments
  add constraint community_repayments_method_check
    check (method in ('bank', 'upi', 'cash', 'card', 'payroll', 'other'));
alter table public.community_repayments drop constraint if exists community_repayments_for_month_check;
alter table public.community_repayments
  add constraint community_repayments_for_month_check
    check (for_month is null or for_month ~ '^\d{4}-\d{2}$');

create index if not exists community_repayments_by_status
  on public.community_repayments (status, created_at desc);

-- A payment made through payroll is an approved expense claim on that
-- month's payslip; the claim points back at it.
alter table public.team_reimbursements
  add column if not exists repayment_id uuid
    references public.community_repayments (id) on delete cascade;
create unique index if not exists team_reimbursements_by_repayment
  on public.team_reimbursements (repayment_id)
  where repayment_id is not null;

-- Costs carry tags too, so every rupee says what it was for.
alter table public.community_expenses
  add column if not exists tags text[] not null default '{}';

-- The community budget per month ('2026-12'); a year's budget is its months.
create table if not exists public.community_budgets (
  month text primary key check (month ~ '^\d{4}-\d{2}$'),
  amount numeric(12, 2) not null check (amount >= 0),
  currency text not null default 'INR',
  notes text not null default '',
  updated_by text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.community_budgets enable row level security;
grant select, insert, update, delete on public.community_budgets to service_role;
revoke all on public.community_budgets from anon, authenticated;
