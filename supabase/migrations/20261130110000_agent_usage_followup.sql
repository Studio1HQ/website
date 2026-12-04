-- Inbound: what the agent spends, two more events, and a proposal file kind.
--
--   agent_usage      one row per thing a run used: the model spend of the run
--                    (source 'model'), and how many calls it made to each
--                    search provider (source 'search'). The worker adds rows
--                    and can never change or remove one. The site reads them
--                    for the founders (spend is shown to founders only).
--
--   agent_events     two more kinds. 'follow_up_due': the follow-up date set
--                    when a proposal was sent has come with no reply, so the
--                    agent drafts a nudge (queued by the daily job
--                    app/api/cron/inbound-follow-ups). 'refresh_profile': look
--                    the company up again and replace About, Funding and Why
--                    fit; no model run.
--
--   agent_files      one more kind, 'proposal', so a proposal document shows
--                    under its own name on the lead page.
--
-- The dollar caps live in agent_settings under the key 'caps' beside the
-- runs-per-day limit, so they need no change here.
--
-- Needs 20261127100000_agent_inbound.sql. Safe to run again.

-- Usage ---------------------------------------------------------------------

create table if not exists public.agent_usage (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  -- The lead the run was for. Kept when the event row goes, gone with the lead.
  org_id uuid references public.outreach_orgs (id) on delete cascade,
  event_id uuid references public.agent_events (id) on delete set null,
  source text not null check (source in ('model', 'search')),
  -- 'model': the model's name, or '' for the whole run. 'search': the provider.
  provider text not null default '' check (char_length(provider) <= 120),
  calls integer not null default 0 check (calls >= 0),
  input_tokens bigint not null default 0 check (input_tokens >= 0),
  output_tokens bigint not null default 0 check (output_tokens >= 0),
  -- At list prices. Null when the price is not known, never a guess.
  usd numeric(10, 4) check (usd is null or (usd >= 0 and usd <= 100000))
);

create index if not exists agent_usage_by_time on public.agent_usage (created_at);
create index if not exists agent_usage_by_org on public.agent_usage (org_id, created_at desc);

alter table public.agent_usage enable row level security;
grant select, insert, update, delete on public.agent_usage to service_role;
revoke all on public.agent_usage from anon, authenticated;

-- The worker: read and add, per column. No update, no delete.
revoke all on public.agent_usage from agent_worker;
grant select on public.agent_usage to agent_worker;
grant insert (org_id, event_id, source, provider, calls, input_tokens, output_tokens, usd)
  on public.agent_usage to agent_worker;

drop policy if exists agent_worker_select on public.agent_usage;
create policy agent_worker_select on public.agent_usage
  for select to agent_worker using (true);

drop policy if exists agent_worker_insert on public.agent_usage;
create policy agent_worker_insert on public.agent_usage
  for insert to agent_worker with check (true);

-- Two more event kinds ------------------------------------------------------

alter table public.agent_events
  drop constraint if exists agent_events_kind_check;

alter table public.agent_events
  add constraint agent_events_kind_check
  check (kind in (
    'lead_created', 'call_notes_added', 'founder_answers', 'proposal_sent',
    'reply_received', 'won', 'lost', 'ask', 'follow_up_due', 'refresh_profile'
  ));

-- One more file kind ----------------------------------------------------------

alter table public.agent_files
  drop constraint if exists agent_files_kind_check;

alter table public.agent_files
  add constraint agent_files_kind_check
  check (kind in ('brief', 'deck_pdf', 'deck_pptx', 'outline', 'proposal', 'other'));
