-- Mail: the dashboard's own contacts, tagged, and the campaigns sent to
-- them (app/internal/(dashboard)/mail, lib/internal/mail).
--
--   mail_contacts      everyone we can email, ONE ROW PER ADDRESS (a unique
--                      index on the lowercased email), with tags saying
--                      where they came from ("Past hackathon", an event's
--                      name, "Imported Dec 2026"…). Importing someone who's
--                      already here adds the new tags to their row; it never
--                      makes a second one.
--   mail_unsubscribes  every address that unsubscribed, from any email.
--                      Campaigns never go to an address on it.
--   mail_campaigns     one email written once and sent to everyone with
--                      any of its tags (minus anyone with an excluded
--                      tag). Each email sent is a row in internal_email_log
--                      with the campaign's id, so delivery (email_delivery)
--                      and "already sent" checks work as for the pipelines.
--
-- The functions merge tags in one statement (PostgREST's upsert would
-- replace the array). The site's server key is the only one with access.
-- Run after 20261211120000_community_referral_links.sql. Safe to run again.

create table if not exists public.mail_contacts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  email text not null check (email = lower(email) and char_length(email) between 3 and 254),
  name text check (char_length(name) <= 200),
  tags text[] not null default '{}',
  fields jsonb not null default '{}'::jsonb,
  added_by text not null
);

create unique index if not exists mail_contacts_email_key on public.mail_contacts (email);
create index if not exists mail_contacts_tags on public.mail_contacts using gin (tags);
create index if not exists mail_contacts_by_created on public.mail_contacts (created_at, id);

create table if not exists public.mail_unsubscribes (
  email text primary key check (email = lower(email)),
  created_at timestamptz not null default now(),
  source text
);

create table if not exists public.mail_campaigns (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null check (char_length(name) between 1 and 120),
  -- Who gets it: contacts with any of `tags`, minus any with `exclude_tags`.
  tags text[] not null default '{}',
  exclude_tags text[] not null default '{}',
  starter text not null default 'custom',
  stream text not null default 'studio1' check (stream in ('studio1', 'hackathons')),
  subject text not null default '' check (char_length(subject) <= 200),
  body text not null default '' check (char_length(body) <= 10000),
  -- The footer line saying why people got it.
  reason text not null default '' check (char_length(reason) <= 300),
  status text not null default 'draft' check (status in ('draft', 'sending', 'sent')),
  scheduled_for timestamptz,
  created_by text not null,
  sent_by text,
  started_at timestamptz,
  finished_at timestamptz,
  -- Held by whoever is sending it, so two tabs never send at once.
  lock_until timestamptz
);

create index if not exists mail_campaigns_by_created on public.mail_campaigns (created_at desc);

alter table public.internal_email_log
  add column if not exists campaign_id uuid references public.mail_campaigns (id) on delete set null;

create index if not exists internal_email_log_by_campaign
  on public.internal_email_log (campaign_id, record_id)
  where campaign_id is not null;
create index if not exists internal_email_log_by_template
  on public.internal_email_log (template, to_email);

-- Adds people, or the new tags (and a missing name) to people already here.
-- rows: [{ "email": "...", "name": "...", "tags": ["..."], "fields": {...} }]
create or replace function public.mail_import_contacts(rows jsonb, actor text)
returns table (added integer, updated integer)
language sql
as $$
  with items as (
    select
      lower(trim(item ->> 'email')) as email,
      nullif(trim(item ->> 'name'), '') as name,
      coalesce(item -> 'tags', '[]'::jsonb) as tags,
      coalesce(item -> 'fields', '{}'::jsonb) as fields
    from jsonb_array_elements(rows) as item
    where coalesce(trim(item ->> 'email'), '') <> ''
  ),
  -- The same address twice in one import: one row, every tag.
  incoming as (
    select
      email,
      (array_agg(name) filter (where name is not null))[1] as name,
      array(
        select distinct tag
        from items as other, jsonb_array_elements_text(other.tags) as tag
        where other.email = items.email
        order by tag
      ) as tags,
      (array_agg(fields))[1] as fields
    from items
    group by email
  ),
  saved as (
    insert into public.mail_contacts as contact (email, name, tags, fields, added_by)
    select email, name, tags, fields, actor from incoming
    on conflict (email) do update set
      tags = array(select distinct tag from unnest(contact.tags || excluded.tags) as tag order by tag),
      name = coalesce(contact.name, excluded.name),
      fields = excluded.fields || contact.fields,
      updated_at = now()
    returning (xmax = 0) as inserted
  )
  select
    count(*) filter (where inserted)::integer,
    count(*) filter (where not inserted)::integer
  from saved;
$$;

-- Adds and removes tags on the given people; returns how many changed.
create or replace function public.mail_tag_contacts(ids uuid[], add_tags text[], remove_tags text[])
returns integer
language sql
as $$
  with changed as (
    update public.mail_contacts
    set tags = array(
          select distinct tag
          from unnest(tags || add_tags) as tag
          where tag <> all (remove_tags)
          order by tag
        ),
        updated_at = now()
    where id = any (ids)
    returning 1
  )
  select count(*)::integer from changed;
$$;

-- Renames a tag on everyone who has it (merging with the new name if they
-- have both); returns how many changed.
create or replace function public.mail_rename_tag(old_tag text, new_tag text)
returns integer
language sql
as $$
  with changed as (
    update public.mail_contacts
    set tags = array(
          select distinct case when tag = old_tag then new_tag else tag end
          from unnest(tags) as tag
          order by 1
        ),
        updated_at = now()
    where tags @> array[old_tag]
    returning 1
  )
  select count(*)::integer from changed;
$$;

-- Every tag with how many people have it, for the filters.
create or replace function public.mail_tag_counts()
returns table (tag text, contacts bigint)
language sql
stable
as $$
  select tag, count(*) from public.mail_contacts, unnest(tags) as tag group by tag order by tag;
$$;

alter table public.mail_contacts enable row level security;
alter table public.mail_unsubscribes enable row level security;
alter table public.mail_campaigns enable row level security;

-- New tables get no grants on this project: without these the dashboard's
-- server key gets "permission denied". Functions are executable by PUBLIC
-- unless revoked.
grant select, insert, update, delete on public.mail_contacts to service_role;
grant select, insert, update, delete on public.mail_unsubscribes to service_role;
grant select, insert, update, delete on public.mail_campaigns to service_role;
revoke all on public.mail_contacts from anon, authenticated;
revoke all on public.mail_unsubscribes from anon, authenticated;
revoke all on public.mail_campaigns from anon, authenticated;

revoke all on function public.mail_import_contacts(jsonb, text) from public, anon, authenticated;
revoke all on function public.mail_tag_contacts(uuid[], text[], text[]) from public, anon, authenticated;
revoke all on function public.mail_rename_tag(text, text) from public, anon, authenticated;
revoke all on function public.mail_tag_counts() from public, anon, authenticated;
grant execute on function public.mail_import_contacts(jsonb, text) to service_role;
grant execute on function public.mail_tag_contacts(uuid[], text[], text[]) to service_role;
grant execute on function public.mail_rename_tag(text, text) to service_role;
grant execute on function public.mail_tag_counts() to service_role;
