-- The founders' board: ideas and plans that aren't for now but shouldn't be
-- forgotten, to talk over from time to time. Only the two founders see it
-- (requireOwner in the app); it's tied to nothing else in the dashboard.

create table if not exists public.founders_board (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 200),
  notes text not null default '' check (char_length(notes) <= 8000),
  -- later: someday · discuss: bring up next time · next: doing soon · done: decided or done
  stage text not null default 'later' check (stage in ('later', 'discuss', 'next', 'done')),
  tags text[] not null default '{}',
  -- "Bring it up on": the day to talk about it again.
  discuss_on date,
  position double precision not null default 0,
  created_by text not null default '',
  updated_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists founders_board_stage on public.founders_board (stage, position);

alter table public.founders_board enable row level security;
grant select, insert, update, delete on public.founders_board to service_role;
revoke all on public.founders_board from anon, authenticated;
