-- Easy, Mixed, and Hard games (#69): start_game picks only the spots of the difficulty asked for,
-- records it, and the leaderboard ranks only Mixed games. Each check raises an exception when it
-- fails, which stops `npm run test:db`.
begin;

-- Six spots: two easy, two hard, two only in Mixed.
update public.locations set active = false;
insert into public.locations (id, name, lat, lng, image, difficulty) values
  ('e1', 'E1', 39.68, -75.75, 'photos/e1e1e1e1e1e1e1e1.jpg', 'easy'),
  ('e2', 'E2', 39.68, -75.75, 'photos/e2e2e2e2e2e2e2e2.jpg', 'easy'),
  ('h1', 'H1', 39.68, -75.75, 'photos/h1h1h1h1h1h1h1h1.jpg', 'hard'),
  ('h2', 'H2', 39.68, -75.75, 'photos/h2h2h2h2h2h2h2h2.jpg', 'hard'),
  ('m1', 'M1', 39.68, -75.75, 'photos/m1m1m1m1m1m1m1m1.jpg', null),
  ('m2', 'M2', 39.68, -75.75, 'photos/m2m2m2m2m2m2m2m2.jpg', null);

insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000d1');
insert into public.profiles (id, display_name) values ('00000000-0000-0000-0000-0000000000d1', 'Ivy');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d1', true);
set local role authenticated;
select (public.start_game(10, 'easy')->>'id') as easy_game \gset
select (public.start_game(10, 'hard')->>'id') as hard_game \gset
select (public.start_game(10, 'mixed')->>'id') as mixed_game \gset
-- A page loaded before difficulties existed asks without one: that's Mixed.
select (public.start_game(3)->>'id') as old_game \gset
do $$
begin
  begin
    perform public.start_game(3, 'expert');
    raise exception 'started a game of an unknown difficulty';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.start_game(3, null);
    raise exception 'started a game with no difficulty';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;

select set_config('test.easy', :'easy_game', true), set_config('test.hard', :'hard_game', true),
       set_config('test.mixed', :'mixed_game', true), set_config('test.old', :'old_game', true);
do $$
declare
  spots_of text := 'select array_agg(location_id order by location_id) from public.game_rounds '
                   'where game_id = $1::uuid';
  easy text[];
  hard text[];
  mixed text[];
begin
  execute spots_of into easy using current_setting('test.easy');
  execute spots_of into hard using current_setting('test.hard');
  execute spots_of into mixed using current_setting('test.mixed');
  assert easy = array['e1', 'e2'], format('Easy plays the easy spots: %s', easy);
  assert hard = array['h1', 'h2'], format('Hard plays the hard spots: %s', hard);
  assert mixed = array['e1', 'e2', 'h1', 'h2', 'm1', 'm2'], 'Mixed plays every spot';
  assert (select rounds from public.games where id = current_setting('test.easy')::uuid) = 2,
    'a difficulty with fewer spots than rounds plays them all';
  assert (select difficulty from public.games where id = current_setting('test.easy')::uuid)
    = 'easy', 'the game records its difficulty';
  assert (select difficulty from public.games where id = current_setting('test.old')::uuid)
    = 'mixed', 'a game started without a difficulty is Mixed';
end $$;

-- With no easy spots at all, an Easy game can't start.
update public.locations set difficulty = null where difficulty = 'easy';
do $$
begin
  begin
    perform public.start_game(3, 'easy');
    raise exception 'started an Easy game with no easy spots';
  exception when no_data_found then null;
  end;
end $$;

-- Only Mixed games are ranked: Ivy's great Easy game isn't on the board, her Mixed one is.
insert into public.games (player, rounds, difficulty, finished_at, total) values
  ('00000000-0000-0000-0000-0000000000d1', 3, 'easy', now(), 15000),
  ('00000000-0000-0000-0000-0000000000d1', 3, 'hard', now(), 14000),
  ('00000000-0000-0000-0000-0000000000d1', 3, 'mixed', now(), 6000);
do $$
begin
  assert (select array_agg(total) from public.leaderboard(3)) = array[6000],
    'only Mixed games are ranked';
end $$;

-- Saved games keep their difficulty, Mixed unless said otherwise.
set local role authenticated;
insert into public.game_history (played_at, rounds, points) values ('2026-12-01', 1, '{1}');
insert into public.game_history (played_at, rounds, points, difficulty)
  values ('2026-12-02', 1, '{2}', 'hard');
do $$
begin
  begin
    insert into public.game_history (played_at, rounds, points, difficulty)
    values ('2026-12-03', 1, '{3}', 'expert');
    raise exception 'saved a game of an unknown difficulty';
  exception when check_violation then null;
  end;
end $$;
create temp table saved as select points[1] as p, difficulty from public.game_history;
reset role;
do $$
begin
  assert (select array_agg(difficulty order by p) from saved) = array['mixed', 'hard'],
    'saved games keep their difficulty';
end $$;

rollback;
