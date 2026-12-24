-- Secret Santa: a proper wishlist and a delivery address.
--
--   secret_santa_gifts   wishes: [{"item", "price", "link"}, …], up to three;
--                        address: {"name", "phone", "address", "city",
--                        "state", "pin"}, shown only to that person's Santa;
--                        note: anything else (size, allergies), now optional
--   secret_santa_reveal  reveals the round and deletes the addresses, which
--                        nobody needs once the gifts have arrived
--   secret_santa         announced_at: when the team was told it's open, so
--                        the bell rings once (app/api/cron/secret-santa)
--
-- Run after 20261224150000_secret_santa_draw_first.sql. Safe to run again.

alter table public.secret_santa_gifts
  add column if not exists wishes jsonb not null default '[]'
    check (jsonb_typeof(wishes) = 'array' and jsonb_array_length(wishes) <= 3),
  add column if not exists address jsonb;

alter table public.secret_santa add column if not exists announced_at timestamptz;

-- Shop links run long.
alter table public.secret_santa_gifts drop constraint if exists secret_santa_gifts_link_check;
alter table public.secret_santa_gifts add constraint secret_santa_gifts_link_check check (char_length(link) <= 2000);

create or replace function public.secret_santa_reveal(p_year integer) returns boolean
language plpgsql set search_path = '' as $$
begin
  perform 1 from public.secret_santa where year = p_year and stage = 'drawn' for update;
  if not found then return false; end if;
  update public.secret_santa_gifts set address = null where year = p_year;
  update public.secret_santa set stage = 'revealed', revealed_at = now() where year = p_year;
  return true;
end $$;

revoke all on function public.secret_santa_reveal(integer) from public, anon, authenticated;
grant execute on function public.secret_santa_reveal(integer) to service_role;

notify pgrst, 'reload schema';
