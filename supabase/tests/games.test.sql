-- Server-side games (#31): players can't read the answers, start_game hands out only photos, and
-- submit_guess scores like src/scoring.ts and reveals an answer only once it's guessed.
-- Each check raises an exception when it fails, which stops `npm run test:db`.
begin;

insert into public.locations (id, name, lat, lng, image, heading, tiles, active) values
  ('behind-smyth', 'Behind Smyth', 39.676511, -75.751233, 'photos/1f86e5b3627f5b11.jpg', 162.8,
   '[{"width": 4096, "cols": 8, "rows": 4}]', true),
  ('laurel-hall', 'Laurel Hall', 39.6802, -75.7529, 'photos/ee926c18c4c0c35b.jpg', null, null, true),
  ('ud-fountain', 'UD Fountain', 39.6781, -75.7517, 'photos/9e9993e49ff57bd5.jpg', 10, null, true),
  ('perkins-lounge', 'Perkins Lounge', 39.6847, -75.7461, 'photos/b42feecfab364a81.jpg', null, null, true),
  ('old-main', 'Old Main', 39.68, -75.75, 'photos/0000000000000000.jpg', null, null, false);
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');

-- Scoring matches src/scoring.ts. Expected values come from running the app's own functions.
do $$
declare
  v record;
begin
  for v in select * from (values
    (39.676511, -75.751233, 39.676511, -75.751233, 0.0, 5000),
    (39.676511, -75.751233, 39.6766, -75.7512, 10.291463289665202, 4990),
    (39.676511, -75.751233, 39.6775, -75.7502, 141.10093325630805, 2086),
    (39.68, -75.75, 39.676419, -75.746464, 500.1292388544818, 191),
    (39.68, -75.75, 39.7, -75.72, 3396.336240419206, 0)) as t(a, b, c, d, meters, points)
  loop
    assert abs(public.distance_meters(v.a, v.b, v.c, v.d) - v.meters) < 1e-6,
      format('distance %s', v);
    assert public.score_for_distance(public.distance_meters(v.a, v.b, v.c, v.d)) = v.points,
      format('points %s', v);
  end loop;
  assert public.score_for_distance(10) = 5000, 'full points at 10 m';
  assert public.score_for_distance(50) = 3830, '50 m';
  assert public.score_for_distance(200) = 1409, '200 m';
  -- Raw scores of 4998.5 and 2000.5 round up, as Math.round does, not to the even neighbour.
  assert public.score_for_distance(10.045006751350298) = 4999, 'half rounds up (4998.5)';
  assert public.score_for_distance(147.40611446784214) = 2001, 'half rounds up (2000.5)';
end $$;

-- Players can't read or change the tables directly, signed in or not.
set local role anon;
do $$
declare
  t text;
begin
  foreach t in array array['locations', 'games', 'game_rounds'] loop
    begin
      execute format('select 1 from public.%I limit 1', t);
      raise exception 'anon could read %', t;
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
set local role authenticated;
do $$
begin
  begin
    update public.games set total = 99999;
    raise exception 'a player could change games';
  exception when insufficient_privilege then null;
  end;
  begin
    perform name from public.locations;
    raise exception 'a player could read locations';
  exception when insufficient_privilege then null;
  end;
end $$;

-- A guest's game: photos only, no answers.
reset role;
select set_config('request.jwt.claim.sub', '', true);
set local role anon;
select public.start_game(3) as game \gset
reset role;
select set_config('test.game', :'game', true);
do $$
declare
  game jsonb := current_setting('test.game')::jsonb;
  photo jsonb;
begin
  assert jsonb_array_length(game->'photos') = 3, 'three photos';
  for photo in select * from jsonb_array_elements(game->'photos') loop
    assert (select array_agg(k order by k) from jsonb_object_keys(photo) k)
      = array['heading', 'image', 'tiles'], format('only image, heading and tiles: %s', photo);
    assert photo->>'image' <> 'photos/0000000000000000.jpg', 'never a spot that is off';
  end loop;
  assert (select count(distinct p->>'image') from jsonb_array_elements(game->'photos') p) = 3,
    'no spot twice';
  assert (select player is null and rounds = 3 and finished_at is null
          from public.games where id = (game->>'id')::uuid), 'a guest game, not finished';
end $$;

-- Guessing: rounds in order, answers only after the guess, and a retry returns the same result.
set local role anon;
do $$
declare
  game uuid := (current_setting('test.game')::jsonb->>'id')::uuid;
begin
  begin
    perform public.submit_guess(game, 2, 39.68, -75.75);
    raise exception 'guessed round 2 first';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.submit_guess(game, 1, 91, -75.75);
    raise exception 'guessed off the map';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.submit_guess(gen_random_uuid(), 1, 39.68, -75.75);
    raise exception 'guessed in a game that does not exist';
  exception when no_data_found then null;
  end;
end $$;
select public.submit_guess((:'game'::jsonb->>'id')::uuid, 1, 39.6781, -75.7517) as first \gset
select public.submit_guess((:'game'::jsonb->>'id')::uuid, 1, 10, 10) as again \gset
reset role;
select set_config('test.first', :'first', true), set_config('test.again', :'again', true);
do $$
declare
  game uuid := (current_setting('test.game')::jsonb->>'id')::uuid;
  first jsonb := current_setting('test.first')::jsonb;
  l public.locations;
begin
  select l2.* into l from public.locations l2
  join public.game_rounds r on r.location_id = l2.id where r.game_id = game and r.round = 1;
  assert first->>'locationId' = l.id and first->>'locationName' = l.name, 'reveals the spot';
  assert (first->'actual'->>'lat')::float8 = l.lat and (first->'actual'->>'lng')::float8 = l.lng,
    'reveals where it is';
  assert (first->>'points')::int
    = public.score_for_distance(public.distance_meters(39.6781, -75.7517, l.lat, l.lng)),
    'scored by distance';
  assert first = current_setting('test.again')::jsonb, 'a second guess at round 1 changes nothing';
end $$;
set local role anon;
select public.submit_guess((:'game'::jsonb->>'id')::uuid, 2, 39.68, -75.75) \gset ignored_
select public.submit_guess((:'game'::jsonb->>'id')::uuid, 3, 39.68, -75.75) \gset ignored_
reset role;
do $$
declare
  game uuid := (current_setting('test.game')::jsonb->>'id')::uuid;
begin
  assert (select finished_at is not null
            and total = (select sum(points) from public.game_rounds where game_id = game)
          from public.games where id = game), 'the last guess finishes the game with its total';
end $$;

-- Asking for more rounds than there are spots plays them all; nonsense round counts fail.
set local role anon;
select public.start_game(10) as big \gset
do $$
begin
  begin
    perform public.start_game(0);
    raise exception 'started a game of 0 rounds';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.start_game(11);
    raise exception 'started a game of 11 rounds';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;
select set_config('test.big', :'big', true);
do $$
begin
  assert jsonb_array_length(current_setting('test.big')::jsonb->'photos') = 4, 'all four active spots';
  assert (select rounds from public.games
          where id = (current_setting('test.big')::jsonb->>'id')::uuid) = 4, 'a game of 4 rounds';
end $$;

-- A signed-in player's game is theirs: nobody else can guess in it, guest or player.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
set local role authenticated;
select public.start_game(3) as mine \gset
reset role;
select set_config('test.mine', :'mine', true);
do $$
begin
  assert (select player from public.games where id = (current_setting('test.mine')::jsonb->>'id')::uuid)
    = '00000000-0000-0000-0000-00000000000a', 'belongs to its player';
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
set local role authenticated;
do $$
begin
  perform public.submit_guess((current_setting('test.mine')::jsonb->>'id')::uuid, 1, 39.68, -75.75);
  raise exception 'another player guessed in it';
exception when no_data_found then null;
end $$;
reset role;
select set_config('request.jwt.claim.sub', '', true);
set local role anon;
do $$
begin
  perform public.submit_guess((current_setting('test.mine')::jsonb->>'id')::uuid, 1, 39.68, -75.75);
  raise exception 'a guest guessed in it';
exception when no_data_found then null;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
reset role;
set local role authenticated;
select public.submit_guess((:'mine'::jsonb->>'id')::uuid, 1, 39.68, -75.75) \gset ignored_

rollback;
