-- Games saved to a signed-in player's account (#67), so their personal bests and recent games on
-- Home are the same on every device. Plan in docs/backend.md. Run it once in the Supabase SQL
-- editor, or with `supabase db push`, after the earlier migrations.
--
-- The browser reports these games, so they're the player's own record and nothing more: the
-- leaderboard reads only public.games, which Supabase scored itself, and never this table.

create table public.game_history (
  player uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- When the last guess was made. A player can't finish two games at once, so it tells their
  -- games apart: the app saves a game again after a dropped connection without a duplicate.
  played_at timestamptz not null,
  -- The same checks as isGameRecord in src/history.ts. The total is always the sum of the points,
  -- so it isn't stored.
  rounds int not null check (rounds between 1 and 10),
  points int[] not null check (
    array_ndims(points) = 1 and cardinality(points) = rounds
    and array_position(points, null) is null
    and 0 <= all (points) and 5000 >= all (points)),
  saved_at timestamptz not null default now(),
  primary key (player, played_at)
);

comment on table public.game_history is
  'Finished games a signed-in player saved from the app. Not scored by Supabase: never ranked.';

-- Players can read, add, and delete only their own games (Clear history on Home deletes them all).
-- Nobody changes a saved game. Guests can't touch the table at all.
alter table public.game_history enable row level security;

create policy "Players can read their own games"
  on public.game_history for select to authenticated
  using ((select auth.uid()) = player);

create policy "Players can save their own games"
  on public.game_history for insert to authenticated
  with check ((select auth.uid()) = player);

create policy "Players can delete their own games"
  on public.game_history for delete to authenticated
  using ((select auth.uid()) = player);

revoke all on table public.game_history from anon, authenticated;
grant select, delete on table public.game_history to authenticated;
grant insert (player, played_at, rounds, points) on table public.game_history to authenticated;
