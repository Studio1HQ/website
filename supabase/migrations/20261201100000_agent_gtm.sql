-- GTM layer: the agent also works on Outreach prospects.
--
--   outreach_orgs.watch  a person marks a prospect to watch; the daily job
--                        checks watched companies for a reason to talk now.
--
--   agent_fit            one row per company: how well it fits what Studio1
--                        sells (strong, good, weak, unclear), the reasons, and
--                        a few small facts the worker keeps between checks
--                        (GitHub stars last time, say). The worker writes it.
--                        It is kept apart from outreach_orgs on purpose: the
--                        worker still cannot edit an Outreach prospect's row.
--
--   agent_signals        a reason to talk to a watched company now: a funding
--                        round, a DevRel role opened, a launch, GitHub stars
--                        climbing, a blog gone quiet. The worker and the daily
--                        job add rows; people dismiss them on the site.
--
--   agent_drafts         a message the agent wrote for someone outside (a
--                        first message, a follow-up, a reply). A founder
--                        approves, edits or drops it. Nothing is ever sent
--                        from here: a person copies it and sends it.
--
--   agent_posts          a message the website prepared for the agent's Slack
--                        app to post in the private leads channel (the Monday
--                        pipeline review). The worker posts it and marks it.
--
--   agent_events         two more kinds, both for Outreach prospects only.
--                        'prospect_kit': a one-page "what we would do for you"
--                        and a first message. 'signal_check': look a watched
--                        company up for signals; no full agent run.
--
--   agent_files          one more kind, 'one_pager'.
--
-- Needs 20261130120000_agent_usage_keep_spend.sql. Safe to run again.

-- Watch ---------------------------------------------------------------------

alter table public.outreach_orgs
  add column if not exists watch boolean not null default false;

create index if not exists outreach_orgs_watched
  on public.outreach_orgs (name) where watch;

-- The worker reads it (a signal check is refused for a company no longer
-- watched). It can never set it: watch is not in its update grant.
grant select (watch) on public.outreach_orgs to agent_worker;

-- Fit -----------------------------------------------------------------------

create table if not exists public.agent_fit (
  org_id uuid primary key references public.outreach_orgs (id) on delete cascade,
  level text not null check (level in ('strong', 'good', 'weak', 'unclear')),
  -- Short plain reasons, most telling first.
  reasons text[] not null default '{}'
    check (cardinality(reasons) <= 8 and char_length(array_to_string(reasons, '')) <= 1200),
  -- Small facts the worker keeps between checks. Keys used: stars (number),
  -- stars_on (date), last_post_on (date). Never anything about a person.
  facts jsonb not null default '{}'::jsonb
    check (jsonb_typeof(facts) = 'object' and pg_column_size(facts) <= 4000),
  checked_at timestamptz not null default now()
);

-- Signals -------------------------------------------------------------------

create table if not exists public.agent_signals (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  org_id uuid not null references public.outreach_orgs (id) on delete cascade,
  event_id uuid references public.agent_events (id) on delete set null,
  kind text not null
    check (kind in ('funding', 'hiring', 'launch', 'github', 'blog_quiet', 'other')),
  strength text not null default 'normal' check (strength in ('strong', 'normal')),
  -- One plain line: "Opened a Developer Advocate role".
  summary text not null check (char_length(summary) between 1 and 240),
  -- Where it was found. Always a page a lookup returned, never a link a model wrote.
  source_url text
    check (source_url is null or (source_url ~ '^https://' and char_length(source_url) <= 1000)),
  -- What tells one signal from the same one found again on a later day.
  dedupe_key text not null check (char_length(dedupe_key) between 1 and 200),
  seen_on date not null default current_date,
  -- Set by the site: when the bell notice went out, and who put it away.
  notified_at timestamptz,
  dismissed_at timestamptz,
  dismissed_by text,
  unique (org_id, kind, dedupe_key)
);

create index if not exists agent_signals_by_time
  on public.agent_signals (created_at desc);
create index if not exists agent_signals_by_org
  on public.agent_signals (org_id, created_at desc);

-- Drafts --------------------------------------------------------------------

create table if not exists public.agent_drafts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  org_id uuid not null references public.outreach_orgs (id) on delete cascade,
  event_id uuid references public.agent_events (id) on delete set null,
  -- The draft file's name in the run's folder, e.g. draft-follow-up.md.
  name text not null check (char_length(name) between 1 and 128),
  kind text not null default 'other'
    check (kind in ('first_message', 'follow_up', 'reply', 'other')),
  channel text not null default 'email'
    check (channel in ('email', 'linkedin', 'x', 'other')),
  subject text not null default '' check (char_length(subject) <= 200),
  body text not null check (char_length(body) between 1 and 6000),
  status text not null default 'waiting'
    check (status in ('waiting', 'approved', 'dropped')),
  -- A person's edit. The agent's own words stay in subject and body.
  final_subject text check (final_subject is null or char_length(final_subject) <= 200),
  final_body text check (final_body is null or char_length(final_body) <= 6000),
  decided_by text,
  decided_at timestamptz
);

create index if not exists agent_drafts_by_status
  on public.agent_drafts (status, created_at desc);
create index if not exists agent_drafts_by_org
  on public.agent_drafts (org_id, created_at desc);
-- One row per draft file per event, so a retried event adds nothing twice.
create unique index if not exists agent_drafts_one_per_event_file
  on public.agent_drafts (event_id, name) where event_id is not null;

-- Posts ---------------------------------------------------------------------

create table if not exists public.agent_posts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  created_by text,
  kind text not null check (kind in ('pipeline_review')),
  -- What to post, built by the website:
  -- {"title": "...", "sections": [{"title": "...", "lines": ["..."]}]}
  body jsonb not null
    check (jsonb_typeof(body) = 'object' and pg_column_size(body) <= 20000),
  status text not null default 'queued'
    check (status in ('queued', 'posting', 'posted', 'skipped', 'failed')),
  finished_at timestamptz,
  -- Safe to show; never a secret.
  error text not null default '' check (char_length(error) <= 500)
);

create index if not exists agent_posts_by_status
  on public.agent_posts (status, created_at);

-- Access: the site's server key only, plus the worker's own role -------------

do $$
declare
  t text;
begin
  foreach t in array array['agent_fit', 'agent_signals', 'agent_drafts', 'agent_posts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('revoke all on public.%I from agent_worker', t);
  end loop;
end $$;

-- The worker, per column. It never deletes, never approves a draft, never
-- dismisses a signal, and never writes what a post says.
grant select on public.agent_fit to agent_worker;
grant insert (org_id, level, reasons, facts, checked_at) on public.agent_fit to agent_worker;
grant update (level, reasons, facts, checked_at) on public.agent_fit to agent_worker;

grant select on public.agent_signals to agent_worker;
grant insert (org_id, event_id, kind, strength, summary, source_url, dedupe_key, seen_on)
  on public.agent_signals to agent_worker;

grant select on public.agent_drafts to agent_worker;
grant insert (org_id, event_id, name, kind, channel, subject, body)
  on public.agent_drafts to agent_worker;

grant select on public.agent_posts to agent_worker;
grant update (status, finished_at, error) on public.agent_posts to agent_worker;

do $$
declare
  rule record;
begin
  for rule in
    select * from (values
      ('agent_fit', 'select'), ('agent_fit', 'insert'), ('agent_fit', 'update'),
      ('agent_signals', 'select'), ('agent_signals', 'insert'),
      ('agent_drafts', 'select'), ('agent_drafts', 'insert'),
      ('agent_posts', 'select'), ('agent_posts', 'update')
    ) as r (tbl, cmd)
  loop
    execute format('drop policy if exists %I on public.%I', 'agent_worker_' || rule.cmd, rule.tbl);
    if rule.cmd = 'select' then
      execute format('create policy %I on public.%I for select to agent_worker using (true)', 'agent_worker_' || rule.cmd, rule.tbl);
    elsif rule.cmd = 'insert' then
      execute format('create policy %I on public.%I for insert to agent_worker with check (true)', 'agent_worker_' || rule.cmd, rule.tbl);
    else
      execute format('create policy %I on public.%I for update to agent_worker using (true) with check (true)', 'agent_worker_' || rule.cmd, rule.tbl);
    end if;
  end loop;
end $$;

-- Two more event kinds --------------------------------------------------------

alter table public.agent_events
  drop constraint if exists agent_events_kind_check;

alter table public.agent_events
  add constraint agent_events_kind_check
  check (kind in (
    'lead_created', 'call_notes_added', 'founder_answers', 'proposal_sent',
    'reply_received', 'won', 'lost', 'ask', 'follow_up_due', 'refresh_profile',
    'prospect_kit', 'signal_check'
  ));

-- One more file kind ----------------------------------------------------------

alter table public.agent_files
  drop constraint if exists agent_files_kind_check;

alter table public.agent_files
  add constraint agent_files_kind_check
  check (kind in ('brief', 'deck_pdf', 'deck_pptx', 'outline', 'proposal', 'one_pager', 'other'));

-- Settings the founders control (the code has the same defaults) --------------

insert into public.agent_settings (key, value) values
  ('watch', '{"enabled": false, "per_day": 5, "every_days": 7}'::jsonb),
  ('fit_profile', '{"text": ""}'::jsonb),
  ('search', '{}'::jsonb)
on conflict (key) do nothing;
