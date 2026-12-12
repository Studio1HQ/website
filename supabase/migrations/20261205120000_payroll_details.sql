-- Payroll details, set once per person and printed on their payslips, and a
-- pay date per payslip.
--
--   team_people.department     shown in the payslip's employee summary
--   team_people.pay_mode       "Bank transfer", "UPI", "Cash"…
--   team_people.bank_account   account number (the PDF shows the last 4 digits)
--   team_people.pan            PAN
--   team_people.left_on        last working day, for people who have left
--   team_payslips.pay_date     when it was paid; empty means the 1st of the
--                              next month
--
-- Like the salary lines, these are read only by the Money pages (founders)
-- and the payslip PDF. Run after 20261204120000_expense_quantity.sql.
-- Safe to run again.

alter table public.team_people
  add column if not exists department text not null default '',
  add column if not exists pay_mode text not null default '',
  add column if not exists bank_account text not null default '',
  add column if not exists pan text not null default '',
  add column if not exists left_on date;

alter table public.team_payslips
  add column if not exists pay_date date;

notify pgrst, 'reload schema';
