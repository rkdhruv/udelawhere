-- Easy, Mixed, and Hard games (#69). Run it once in the Supabase SQL editor, or with
-- `supabase db push`, after the earlier migrations; then run `npm run --silent db:locations` again
-- (see docs/backend.md), which fills in each spot's difficulty.
--
-- Which spots are easy or hard is worked out in src/difficulty.ts from the team's playtests (#59),
-- and loaded here with the locations, so the app and Supabase always agree.

-- 'easy' or 'hard' for the top and bottom thirds of the spots the playtests measured well enough;
-- null for every other spot, which plays only in Mixed.
alter table public.locations
  add column difficulty text check (difficulty in ('easy', 'hard'));

-- Every game so far was Mixed.
alter table public.games
  add column difficulty text not null default 'mixed'
    check (difficulty in ('easy', 'mixed', 'hard'));

alter table public.game_history
  add column difficulty text not null default 'mixed'
    check (difficulty in ('easy', 'mixed', 'hard'));
grant insert (difficulty) on table public.game_history to authenticated;

-- start_game as before (20261117000000_games.sql), picking only from the spots of `difficulty`.
-- Replaced rather than overloaded, so a call with only round_count, as from a page loaded before
-- this change, still means Mixed.
drop function public.start_game(int);

create function public.start_game(round_count int, difficulty text default 'mixed')
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  new_id uuid;
  picked int;
begin
  if round_count is null or round_count not between 1 and 10 then
    raise exception 'round_count must be from 1 to 10' using errcode = '22023';
  end if;
  if start_game.difficulty is null or start_game.difficulty not in ('easy', 'mixed', 'hard') then
    raise exception 'difficulty must be easy, mixed, or hard' using errcode = '22023';
  end if;

  insert into public.games (player, rounds, difficulty)
  values (auth.uid(), round_count, start_game.difficulty)
  returning id into new_id;

  insert into public.game_rounds (game_id, round, location_id)
  select new_id, row_number() over (), id
  from (select l.id from public.locations l
        where l.active
          and (start_game.difficulty = 'mixed' or l.difficulty = start_game.difficulty)
        order by random() limit round_count) as l;
  get diagnostics picked = row_count;

  if picked = 0 then
    raise exception 'there are no locations to play' using errcode = 'P0002';
  end if;
  -- Fewer spots than rounds asked for plays them all.
  update public.games set rounds = picked where id = new_id;

  return jsonb_build_object(
    'id', new_id,
    'photos', (
      select jsonb_agg(jsonb_build_object('image', l.image, 'heading', l.heading, 'tiles', l.tiles)
                       order by r.round)
      from public.game_rounds r join public.locations l on l.id = r.location_id
      where r.game_id = new_id));
end;
$$;

revoke execute on function public.start_game(int, text) from public;
grant execute on function public.start_game(int, text) to anon, authenticated;

-- The leaderboard as before (20261117000001_leaderboard.sql), ranking only Mixed games: Easy and
-- Hard play different spots, so their totals don't compare with everyone else's.
create or replace function public.leaderboard(round_count int, max_rows int default 20)
returns table (rank int, display_name text, total int, finished_at timestamptz, is_you boolean)
language sql stable security definer
set search_path = ''
as $$
  with best as (
    select distinct on (g.player) g.player, g.total, g.finished_at
    from public.games g
    -- Only the settings screen's choices have boards; a game cut short because there weren't
    -- enough spots has none.
    where round_count in (3, 5, 10)
      and g.rounds = round_count and g.difficulty = 'mixed'
      and g.finished_at is not null and g.player is not null
    order by g.player, g.total desc, g.finished_at
  )
  select (rank() over (order by b.total desc))::int,
         p.display_name,
         b.total,
         b.finished_at,
         coalesce(b.player = (select auth.uid()), false)
  from best b
  join public.profiles p on p.id = b.player
  order by b.total desc, b.finished_at
  limit least(greatest(coalesce(max_rows, 20), 1), 100);
$$;
