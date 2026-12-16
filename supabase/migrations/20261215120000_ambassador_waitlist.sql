-- The Studio1 Ambassador waitlist (/ambassador-programs) collects emails in
-- community_subscribers with source 'ambassador'. The subscribers view now
-- shows that as its own "signed up on" (ambassador) instead of folding it
-- into community. Otherwise the view is as
-- 20261201120000_hackathon_waitlist_partners.sql left it. Safe to run again.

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
    select case when source = 'ambassador' then 'ambassador' else 'community' end,
      lower(email), null::text, created_at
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

grant select on public.email_subscribers to service_role;
revoke all on public.email_subscribers from anon, authenticated;
