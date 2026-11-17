-- The leaderboard (#58): best game per signed-in player, ranked per round count, with ties, and
-- never a guest. Each check raises an exception when it fails, which stops `npm run test:db`.
begin;

insert into auth.users (id) values
  ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000a2'),
  ('00000000-0000-0000-0000-0000000000a3'), ('00000000-0000-0000-0000-0000000000a4'),
  ('00000000-0000-0000-0000-0000000000a5');
insert into public.profiles (id, display_name) values
  ('00000000-0000-0000-0000-0000000000a1', 'Ana'), ('00000000-0000-0000-0000-0000000000a2', 'Ben'),
  ('00000000-0000-0000-0000-0000000000a3', 'Cy'), ('00000000-0000-0000-0000-0000000000a4', 'Di');
-- a5 has no profile yet, so has no name to show.

-- Finished games, straight into the table: start_game and submit_guess are tested in games.test.sql.
insert into public.games (player, rounds, started_at, finished_at, total) values
  -- 5 rounds. Ana's best is 20000; Ben and Cy tie at 18000, Ben first.
  ('00000000-0000-0000-0000-0000000000a1', 5, '2026-11-01', '2026-11-01 10:00', 12000),
  ('00000000-0000-0000-0000-0000000000a1', 5, '2026-11-02', '2026-11-02 10:00', 20000),
  ('00000000-0000-0000-0000-0000000000a2', 5, '2026-11-01', '2026-11-01 09:00', 18000),
  ('00000000-0000-0000-0000-0000000000a3', 5, '2026-11-03', '2026-11-03 09:00', 18000),
  ('00000000-0000-0000-0000-0000000000a4', 5, '2026-11-01', '2026-11-01 08:00', 5000),
  -- Ana hit 20000 again later: still listed once, at the first time.
  ('00000000-0000-0000-0000-0000000000a1', 5, '2026-11-04', '2026-11-04 10:00', 20000),
  -- A guest's 25000, a player without a profile, and an unfinished game: none appear.
  (null, 5, '2026-11-01', '2026-11-01 11:00', 25000),
  ('00000000-0000-0000-0000-0000000000a5', 5, '2026-11-01', '2026-11-01 12:00', 24000),
  ('00000000-0000-0000-0000-0000000000a4', 5, '2026-11-05', null, null),
  -- Other round counts: their own boards, and a game cut to 4 rounds is on none.
  ('00000000-0000-0000-0000-0000000000a4', 3, '2026-11-01', '2026-11-01 10:00', 14000),
  ('00000000-0000-0000-0000-0000000000a2', 3, '2026-11-01', '2026-11-01 11:00', 9000),
  ('00000000-0000-0000-0000-0000000000a3', 10, '2026-11-01', '2026-11-01 10:00', 31000),
  ('00000000-0000-0000-0000-0000000000a3', 4, '2026-11-01', '2026-11-01 10:00', 19999);

-- Anyone can read the board, guests included.
set local role anon;
create temp table board5 as select * from public.leaderboard(5);
create temp table board3 as select * from public.leaderboard(3);
create temp table board10 as select * from public.leaderboard(10);
create temp table board4 as select * from public.leaderboard(4);
create temp table top2 as select * from public.leaderboard(5, 2);
reset role;

do $$
begin
  assert (select array_agg(format('%s %s %s', rank, display_name, total) order by rank, finished_at)
          from board5)
    = array['1 Ana 20000', '2 Ben 18000', '2 Cy 18000', '4 Di 5000'],
    format('5-round board: %s', (select array_agg(display_name) from board5));
  assert (select finished_at from board5 where display_name = 'Ana') = '2026-11-02 10:00',
    'a best reached twice is listed at the first time';
  assert not exists (select 1 from board5 where is_you), 'a guest is nobody on the board';
  assert (select array_agg(display_name order by rank) from board3) = array['Di', 'Ben'],
    '3-round board';
  assert (select array_agg(display_name) from board10) = array['Cy'], '10-round board';
  assert not exists (select 1 from board4), 'a game cut to 4 rounds is on no board';
  assert (select array_agg(display_name order by rank) from top2) = array['Ana', 'Ben'],
    'max_rows limits the board';
end $$;

-- A signed-in player sees their own entry marked.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a3', true);
set local role authenticated;
create temp table mine as select * from public.leaderboard(5);
reset role;
do $$
begin
  assert (select array_agg(display_name) from mine where is_you) = array['Cy'], 'marks the caller';
end $$;

-- A game played through the functions lands on the board once it's finished.
insert into public.locations (id, name, lat, lng, image) values
  ('a', 'A', 39.68, -75.75, 'photos/aaaaaaaaaaaaaaaa.jpg'),
  ('b', 'B', 39.681, -75.751, 'photos/bbbbbbbbbbbbbbbb.jpg'),
  ('c', 'C', 39.682, -75.752, 'photos/cccccccccccccccc.jpg');
update public.locations set active = false where id not in ('a', 'b', 'c');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', true);
set local role authenticated;
select (public.start_game(3)->>'id') as game \gset
select public.submit_guess(:'game', 1, 39.68, -75.75) \gset ignored_
select public.submit_guess(:'game', 2, 39.68, -75.75) \gset ignored_
create temp table midgame as select * from public.leaderboard(3);
select public.submit_guess(:'game', 3, 39.68, -75.75) \gset ignored_
create temp table after as select * from public.leaderboard(3);
reset role;
do $$
declare
  played int := (select total from public.games where player = '00000000-0000-0000-0000-0000000000a2'
                 and rounds = 3 and finished_at > now() - interval '1 minute');
begin
  assert (select total from midgame where display_name = 'Ben') = 9000, 'unfinished games wait';
  assert (select total from after where display_name = 'Ben') = greatest(played, 9000),
    'a finished game counts toward the best';
end $$;

rollback;
