-- Secret Santa for Studio1's employees (/internal/secret-santa).
--
-- Each person picks a gift worth ₹100 to ₹500. A founder then presses Draw
-- and every gift goes to a random other person: the giver sees who theirs is
-- for, and nobody (founders included) sees the rest until it's revealed.
--
--   secret_santa         one round per year: open → drawn → revealed
--   secret_santa_gifts   one gift per person per round, and who it goes to
--   secret_santa_draw    the draw, all in one go
--   team_audit           takes the area 'santa'
--
-- Run this once in the Supabase SQL editor. Safe to run again.

create table if not exists public.secret_santa (
  year integer primary key check (year between 2026 and 2100),
  stage text not null default 'open' check (stage in ('open', 'drawn', 'revealed')),
  drawn_at timestamptz,
  revealed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.secret_santa_gifts (
  year integer not null references public.secret_santa (year),
  email text not null check (email = lower(email)),
  gift text not null check (char_length(gift) between 1 and 120),
  -- Whole rupees.
  price integer not null check (price between 100 and 500),
  link text not null default '' check (char_length(link) <= 500),
  -- For their own Santa: where to send it, sizes, allergies.
  note text not null default '' check (char_length(note) <= 500),
  -- Set by the draw. Null after it means they had left the team by then.
  gives_to text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (year, email),
  unique (year, gives_to),
  check (gives_to is null or gives_to <> email)
);

-- Once names are drawn only the note may change. The row lock makes a save
-- and the draw wait for each other, so nobody slips in halfway.
create or replace function public.secret_santa_guard() returns trigger
language plpgsql set search_path = '' as $$
declare
  now_stage text;
begin
  select stage into now_stage from public.secret_santa
    where year = case when tg_op = 'DELETE' then old.year else new.year end
    for share;
  if now_stage is distinct from 'open' and not (
    tg_op = 'UPDATE'
    and (new.year, new.email, new.gift, new.price, new.link, new.gives_to)
      is not distinct from (old.year, old.email, old.gift, old.price, old.link, old.gives_to)
  ) then
    raise exception 'santa_closed';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

drop trigger if exists secret_santa_guard on public.secret_santa_gifts;
create trigger secret_santa_guard before insert or update or delete
  on public.secret_santa_gifts for each row execute function public.secret_santa_guard();

-- Puts everyone in a random circle and has each give to the next, so nobody
-- gets their own gift and everybody gets exactly one. Returns how many.
create or replace function public.secret_santa_draw(p_year integer) returns integer
language plpgsql set search_path = '' as $$
declare
  now_stage text;
  circle text[];
  total integer;
begin
  select stage into now_stage from public.secret_santa where year = p_year for update;
  if now_stage is distinct from 'open' then raise exception 'santa_closed'; end if;

  -- Only people still on the team as employees.
  select array_agg(g.email order by random()) into circle
    from public.secret_santa_gifts g
    join public.team_people p on p.email = g.email and p.active and p.kind = 'employee'
    where g.year = p_year;
  total := coalesce(array_length(circle, 1), 0);
  if total < 3 then raise exception 'santa_too_few'; end if;

  update public.secret_santa_gifts g
    set gives_to = circle[(place.n % total) + 1]
    from unnest(circle) with ordinality as place(email, n)
    where g.year = p_year and g.email = place.email;
  update public.secret_santa set stage = 'drawn', drawn_at = now() where year = p_year;
  return total;
end $$;

insert into public.secret_santa (year) values (2026) on conflict do nothing;

-- Access: the site's server key only -------------------------------------

alter table public.secret_santa enable row level security;
alter table public.secret_santa_gifts enable row level security;
grant select, insert, update, delete on public.secret_santa, public.secret_santa_gifts to service_role;
revoke all on public.secret_santa, public.secret_santa_gifts from anon, authenticated;
revoke all on function public.secret_santa_draw(integer) from public, anon, authenticated;
grant execute on function public.secret_santa_draw(integer) to service_role;

do $$
begin
  if to_regclass('public.team_audit') is not null then
    alter table public.team_audit drop constraint if exists team_audit_area_check;
    alter table public.team_audit add constraint team_audit_area_check
      check (area in ('payments', 'payroll', 'claims', 'attendance', 'people', 'intake', 'influencers', 'job_board', 'inbound', 'santa'));
  end if;
end $$;

notify pgrst, 'reload schema';
