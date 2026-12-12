-- Builder House hackathon site forms (builderhouse.studio1hq.com), posted
-- cross-origin to this site's API routes:
--   hackathon_waitlist              /api/hackathons/waitlist   (who wants to hear when registrations open)
--   hackathon_partner_applications  /api/hackathons/partners   (sponsors and community partners)
--
-- Same setup as the other forms: the site writes from its API route with the
-- service-role key (lib/supabase-server.ts). RLS is on with no policies, so
-- the public anon key can neither read nor write the tables. The community
-- team reviews entries on the dashboard (Community > Hackathon waitlist and
-- Partner applications), with the same status, tags, notes and email tools
-- as hackathon sign-ups.
--
-- The waitlist keeps one row per (hackathon, email): joining again is turned
-- away by the unique index and the route answers { ok: true, already: true }.
-- Partner applications allow several per email, like campus applications.
-- The partner contact's name is in `name` (and their email in `email`), so
-- the dashboard's list, email and unsubscribe tools work on it unchanged.
--
-- Also recreates the two views every form feeds:
--   submissions        every entry from every form (Overview, "other entries")
--   email_subscribers  the mailing list (only entries with email_updates)
-- (submissions as 20261127140000 left it, email_subscribers as 20261127120000),
-- plus the two new tables.
--
-- Run after 20261127140000_campus_applications_shorter.sql. Safe to run again.

create table if not exists public.hackathon_waitlist (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  hackathon_slug text not null,
  name text not null,
  email text not null,
  role text not null check (role in ('student', 'professional', 'other')),
  -- College or company.
  organisation text,
  city text,
  -- Where on the site they joined from ("hero", "airlock"…) and a referral code.
  source text,
  ref text,

  contact_consent boolean not null default false,
  email_updates boolean not null default false,

  -- For the community team, on the dashboard.
  review_status text not null default 'new'
    check (review_status in ('new', 'notified', 'registered', 'removed')),
  review_notes text,
  tags text[] not null default '{}',
  reviewed_by text
);

create or replace trigger hackathon_waitlist_updated_at
  before update on public.hackathon_waitlist
  for each row execute function public.set_updated_at();

create unique index if not exists hackathon_waitlist_one_per_email
  on public.hackathon_waitlist (hackathon_slug, lower(email));
create index if not exists hackathon_waitlist_by_status
  on public.hackathon_waitlist (review_status, created_at desc);
create index if not exists hackathon_waitlist_by_tag
  on public.hackathon_waitlist using gin (tags);

create table if not exists public.hackathon_partner_applications (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  hackathon_slug text not null,
  kind text not null
    check (kind in ('sponsor', 'community_partner', 'chapter_partner', 'partner')),

  -- The organisation.
  org_name text not null,
  org_url text,
  -- Community size or reach.
  audience text,

  -- The contact.
  name text not null,
  email text not null,
  contact_role text,
  phone text,

  -- What they'd like to do together.
  message text not null,

  contact_consent boolean not null default false,
  email_updates boolean not null default false,

  -- For the community team, on the dashboard.
  review_status text not null default 'new'
    check (review_status in ('new', 'contacted', 'in_talks', 'won', 'declined')),
  review_notes text,
  tags text[] not null default '{}',
  reviewed_by text
);

create or replace trigger hackathon_partner_applications_updated_at
  before update on public.hackathon_partner_applications
  for each row execute function public.set_updated_at();

create index if not exists hackathon_partner_applications_by_status
  on public.hackathon_partner_applications (review_status, created_at desc);
create index if not exists hackathon_partner_applications_by_email
  on public.hackathon_partner_applications (lower(email));
create index if not exists hackathon_partner_applications_by_tag
  on public.hackathon_partner_applications using gin (tags);

alter table public.hackathon_waitlist enable row level security;
alter table public.hackathon_partner_applications enable row level security;
-- New tables get no grants on this project: without this the forms' routes,
-- the dashboard and the security_invoker views below all fail with
-- "permission denied".
grant select, insert, update, delete on public.hackathon_waitlist to service_role;
grant select, insert, update, delete on public.hackathon_partner_applications to service_role;
revoke all on public.hackathon_waitlist from anon, authenticated;
revoke all on public.hackathon_partner_applications from anon, authenticated;

-- Every entry from every form, as 20261127140000 left it, plus the waitlist
-- (program = the event's slug, role = their role) and partner applications
-- (program = the organisation, role = the kind of partner).
create or replace view public.submissions
with (security_invoker = true) as
  select
    'hackathon'::text as form,
    id as record_id,
    hackathon_slug as program_id,
    hackathon_name as program,
    name,
    lower(email) as email,
    country as location,
    role,
    review_status,
    partner_consent,
    created_at,
    updated_at
  from public.hackathon_registrations
  union all
  select
    'job',
    id,
    job_id,
    job_title,
    name,
    lower(email),
    location,
    job_title,
    review_status,
    false,
    created_at,
    updated_at
  from public.job_applications
  union all
  select
    'devrel_cohort',
    id,
    cohort,
    'DevRel ' || cohort,
    name,
    lower(email),
    location,
    role,
    review_status,
    partner_consent,
    created_at,
    updated_at
  from public.devrel_cohort_applications
  union all
  select
    'campus',
    id,
    null::text,
    community_name,
    name,
    lower(email),
    college,
    null::text,
    review_status,
    false,
    created_at,
    updated_at
  from public.campus_applications
  union all
  select
    'hackathon_waitlist',
    id,
    hackathon_slug,
    hackathon_slug,
    name,
    lower(email),
    city,
    role,
    review_status,
    false,
    created_at,
    updated_at
  from public.hackathon_waitlist
  union all
  select
    'hackathon_partner',
    id,
    hackathon_slug,
    org_name,
    name,
    lower(email),
    null::text,
    kind,
    review_status,
    false,
    created_at,
    updated_at
  from public.hackathon_partner_applications;

-- The mailing list, as 20261127120000_campus_applications.sql left it, plus
-- waitlist and partner contacts who opted in.
create or replace view public.email_subscribers
with (security_invoker = true) as
  with opted_in as (
    select 'hackathon'::text as form, lower(email) as email, name, created_at
    from public.hackathon_registrations where email_updates
    union all
    select 'job', lower(email), name, created_at
    from public.job_applications where email_updates
    union all
    select 'devrel_cohort', lower(email), name, created_at
    from public.devrel_cohort_applications where email_updates
    union all
    select form, email, name, first_seen
    from public.kept_contacts where email_updates
    union all
    select 'community', lower(email), null::text, created_at
    from public.community_subscribers
    union all
    select 'campus', lower(email), name, created_at
    from public.campus_applications where email_updates
    union all
    select 'hackathon_waitlist', lower(email), name, created_at
    from public.hackathon_waitlist where email_updates
    union all
    select 'hackathon_partner', lower(email), name, created_at
    from public.hackathon_partner_applications where email_updates
  )
  select
    email,
    (array_agg(name order by created_at desc) filter (where name is not null))[1] as name,
    array_agg(distinct form) as forms,
    min(created_at) as first_opted_in,
    max(created_at) as last_seen
  from opted_in
  group by email;

grant select on public.submissions, public.email_subscribers to service_role;
revoke all on public.submissions, public.email_subscribers from anon, authenticated;
