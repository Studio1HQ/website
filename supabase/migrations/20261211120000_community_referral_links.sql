-- Referral links for community partners: one row per partner and campaign
-- (the Buildathon first). The code is what the partner's link carries
-- (?ref=<code>); the dashboard's Community > Referral links page makes and
-- lists them and shows the visits and sign-ups that came through each.
-- Archived links keep their row (archived_at set) so the code stays taken.
--
-- Until this runs, the page says so and nothing else is affected. Safe to
-- run again.

create table if not exists public.community_referral_links (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by text,
  updated_by text,

  campaign text not null check (campaign ~ '^[a-z0-9-]{2,40}$'),
  partner_name text not null check (char_length(partner_name) between 1 and 120),
  code text not null check (code ~ '^[a-z0-9-]{2,40}$'),
  contact text not null default '' check (char_length(contact) <= 160),
  notes text not null default '' check (char_length(notes) <= 300),
  archived_at timestamptz,

  constraint community_referral_links_code_once unique (campaign, code)
);

-- Access: the site's server key only, like the other community tables.
alter table public.community_referral_links enable row level security;
grant select, insert, update, delete on public.community_referral_links to service_role;
revoke all on public.community_referral_links from anon, authenticated;

-- The links handed out on 10 Dec, before this page existed.
insert into public.community_referral_links (campaign, partner_name, code, created_by, updated_by)
values
  ('buildathon-2026', 'React Kolkata', 'reactkolkata', 'arindam@studio1hq.com', 'arindam@studio1hq.com'),
  ('buildathon-2026', 'Geniffy', 'geniffy', 'arindam@studio1hq.com', 'arindam@studio1hq.com'),
  ('buildathon-2026', 'Taku', 'taku', 'arindam@studio1hq.com', 'arindam@studio1hq.com')
on conflict on constraint community_referral_links_code_once do nothing;
