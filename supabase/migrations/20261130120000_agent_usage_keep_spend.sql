-- Inbound: spend stays on the books when a lead is deleted.
--
-- agent_usage.org_id was "on delete cascade", so deleting a lead (a spam
-- booking, say) also deleted what the agent had spent on it, and this month's
-- total, which the monthly limit is checked against, went down. The money was
-- still spent. Now the usage rows stay and only lose their link to the lead.
--
-- Needs 20261130110000_agent_usage_followup.sql. Safe to run again.

alter table public.agent_usage
  drop constraint if exists agent_usage_org_id_fkey;

alter table public.agent_usage
  add constraint agent_usage_org_id_fkey
  foreign key (org_id) references public.outreach_orgs (id) on delete set null;
