-- Secret Santa the usual way round: join with a wishlist, draw names, then
-- pick a gift worth ₹100 to ₹500 for the person you got. Interns are in too.
--
--   secret_santa_gifts   the gift and price are empty until after the draw;
--                        note is the wishlist (and where to send it)
--   secret_santa_guard   after the draw, gifts and wishlists can change but
--                        who gives to whom can't; after the reveal, nothing
--   secret_santa_draw    takes everyone active on the team, interns included
--
-- Run after 20261224120000_secret_santa.sql. Safe to run again.

alter table public.secret_santa_gifts alter column gift drop not null;
alter table public.secret_santa_gifts alter column price drop not null;

-- The row lock makes a save and the draw wait for each other, so nobody
-- slips in halfway.
create or replace function public.secret_santa_guard() returns trigger
language plpgsql set search_path = '' as $$
declare
  now_stage text;
begin
  select stage into now_stage from public.secret_santa
    where year = case when tg_op = 'DELETE' then old.year else new.year end
    for share;
  if now_stage is distinct from 'open' and not (
    now_stage = 'drawn'
    and tg_op = 'UPDATE'
    and (new.year, new.email, new.gives_to) is not distinct from (old.year, old.email, old.gives_to)
  ) then
    raise exception 'santa_closed';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

-- Puts everyone in a random circle and has each give to the next, so nobody
-- gets themselves and everybody gets exactly one gift. Returns how many.
create or replace function public.secret_santa_draw(p_year integer) returns integer
language plpgsql set search_path = '' as $$
declare
  now_stage text;
  circle text[];
  total integer;
begin
  select stage into now_stage from public.secret_santa where year = p_year for update;
  if now_stage is distinct from 'open' then raise exception 'santa_closed'; end if;

  -- Only people still on the team.
  select array_agg(g.email order by random()) into circle
    from public.secret_santa_gifts g
    join public.team_people p on p.email = g.email and p.active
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

notify pgrst, 'reload schema';
