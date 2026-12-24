-- Secret Santa: the draw needs four people, not three.
--
-- With three in one circle, the person you give to can't be your Santa, so
-- it has to be the third: everyone could work out theirs. The page already
-- keeps the Draw button off below four (MIN_PEOPLE in
-- lib/internal/santa/shared.ts); this makes the database refuse it too.
--
--   secret_santa_draw   raises santa_too_few below four people
--
-- Run after 20261224170000_secret_santa_wishes_address.sql. Safe to run again.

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
  if total < 4 then raise exception 'santa_too_few'; end if;

  update public.secret_santa_gifts g
    set gives_to = circle[(place.n % total) + 1]
    from unnest(circle) with ordinality as place(email, n)
    where g.year = p_year and g.email = place.email;
  update public.secret_santa set stage = 'drawn', drawn_at = now() where year = p_year;
  return total;
end $$;

revoke all on function public.secret_santa_draw(integer) from public, anon, authenticated;
grant execute on function public.secret_santa_draw(integer) to service_role;

notify pgrst, 'reload schema';
