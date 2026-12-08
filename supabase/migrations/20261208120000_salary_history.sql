-- Salary changes over time: what someone was paid in earlier periods, so a
-- payslip for an old month starts from the salary they had then.
--
--   team_people.salary_history   [{"until": "2025-06", "earnings": [...], "deductions": [...]}]
--                                "up to and including June 2025 the salary
--                                was this". Months after the last entry use
--                                the current salary lines (earnings, deductions).
--
-- Read only by the Money pages (founders), like the salary lines. Run after
-- 20261205120000_payroll_details.sql. Safe to run again.

alter table public.team_people
  add column if not exists salary_history jsonb not null default '[]';

notify pgrst, 'reload schema';
