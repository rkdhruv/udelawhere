-- Deleting an account (#68): it removes the player's profile, scored games (so their leaderboard
-- entry), and saved games, and nobody else's. Guests can't call it. Each check raises an exception
-- when it fails, which stops `npm run test:db`.
begin;

insert into auth.users (id) values
  ('00000000-0000-0000-0000-0000000000c1'), ('00000000-0000-0000-0000-0000000000c2');
insert into public.profiles (id, display_name) values
  ('00000000-0000-0000-0000-0000000000c1', 'Gus'), ('00000000-0000-0000-0000-0000000000c2', 'Hal');
insert into public.locations (id, name, lat, lng, image) values
  ('del-a', 'A', 39.68, -75.75, 'photos/delaaaaaaaaaaaaa.jpg');
insert into public.games (id, player, rounds, finished_at, total) values
  ('00000000-0000-0000-0000-00000000c1c1', '00000000-0000-0000-0000-0000000000c1', 3, now(), 15000),
  ('00000000-0000-0000-0000-00000000c2c2', '00000000-0000-0000-0000-0000000000c2', 3, now(), 9000);
insert into public.game_rounds (game_id, round, location_id) values
  ('00000000-0000-0000-0000-00000000c1c1', 1, 'del-a'),
  ('00000000-0000-0000-0000-00000000c2c2', 1, 'del-a');
insert into public.game_history (player, played_at, rounds, points) values
  ('00000000-0000-0000-0000-0000000000c1', '2026-12-01', 1, '{100}'),
  ('00000000-0000-0000-0000-0000000000c2', '2026-12-01', 1, '{200}');

do $$
begin
  assert (select array_agg(display_name order by rank) from public.leaderboard(3))
    = array['Gus', 'Hal'], 'both on the board before';
end $$;

-- A guest can't call it at all.
select set_config('request.jwt.claim.sub', '', true);
set local role anon;
do $$
begin
  begin
    perform public.delete_account();
    raise exception 'a guest could call delete_account';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Gus deletes his account.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', true);
set local role authenticated;
select public.delete_account();
reset role;

do $$
declare
  gus uuid := '00000000-0000-0000-0000-0000000000c1';
  hal uuid := '00000000-0000-0000-0000-0000000000c2';
begin
  assert not exists (select 1 from auth.users where id = gus), 'Gus''s user is gone';
  assert not exists (select 1 from public.profiles where id = gus), 'his profile is gone';
  assert not exists (select 1 from public.games where player = gus), 'his scored games are gone';
  assert not exists (select 1 from public.game_rounds
                     where game_id = '00000000-0000-0000-0000-00000000c1c1'), 'and their rounds';
  assert not exists (select 1 from public.game_history where player = gus), 'his saved games are gone';
  assert (select array_agg(display_name) from public.leaderboard(3)) = array['Hal'],
    'he is off the leaderboard';

  assert exists (select 1 from auth.users where id = hal), 'Hal''s user is untouched';
  assert exists (select 1 from public.profiles where id = hal), 'Hal''s profile is untouched';
  assert (select count(*) from public.game_rounds
          where game_id = '00000000-0000-0000-0000-00000000c2c2') = 1, 'Hal''s games are untouched';
  assert exists (select 1 from public.game_history where player = hal), 'Hal''s saved games too';
end $$;

-- A signed-in caller whose user no longer exists deletes nothing more, and doesn't fail.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', true);
set local role authenticated;
select public.delete_account();
reset role;
do $$
begin
  assert (select count(*) from auth.users) = 1, 'deleting again changes nothing';
end $$;

rollback;
