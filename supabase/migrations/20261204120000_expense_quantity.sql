-- How many of a thing a community cost bought (50 stickers, 3 banners), so
-- the event budget can show what one cost. Optional; safe to run again.

alter table public.community_expenses
  add column if not exists quantity integer;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'community_expenses_quantity_check'
  ) then
    alter table public.community_expenses
      add constraint community_expenses_quantity_check check (quantity is null or quantity > 0);
  end if;
end $$;
