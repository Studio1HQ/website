-- Event costs a teammate paid out of their own pocket, repaid through payroll.
--
-- A cost on an event's budget (community_expenses) can now say who paid it:
-- blank for Studio1 paying the vendor itself, or a teammate on the People
-- list. While such a cost is owed ("To pay"), the dashboard keeps an expense
-- claim for that teammate in step with it (team_reimbursements, source
-- 'event', pointing back at the cost), with the cost's bill as its receipt.
-- Founders approve it onto a payslip month like any claim; once that payslip
-- goes out, the cost is marked paid. Safe to run again.

alter table public.community_expenses
  add column if not exists paid_by text
    references public.team_people (email) on update cascade on delete set null;

alter table public.team_reimbursements
  add column if not exists expense_id uuid
    references public.community_expenses (id) on delete set null;

-- One claim per cost.
create unique index if not exists team_reimbursements_by_expense
  on public.team_reimbursements (expense_id)
  where expense_id is not null;

alter table public.team_reimbursements
  drop constraint if exists team_reimbursements_source_check;
alter table public.team_reimbursements
  add constraint team_reimbursements_source_check
    check (source in ('dashboard', 'email', 'event'));
