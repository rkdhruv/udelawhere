-- Games scored by Supabase, so players can't look up the answers (#31). Plan in docs/backend.md.
-- Run it once in the Supabase SQL editor, or with `supabase db push`, after the profiles migration.
--
-- The browser never reads these tables. It plays through two functions: start_game hands out a
-- game's photos without saying where they were taken, and submit_guess scores a guess and only
-- then reveals that round's answer.

create table public.locations (
  -- The same ids, names and coordinates as data/locations.json, loaded by `npm run db:locations`
  -- (see docs/backend.md).
  id text primary key,
  name text not null,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  -- What the player sees: the photo's random file name, its compass heading, and its tile levels
  -- from data/tiles.json. None of these say where it was taken.
  image text not null unique,
  heading double precision check (heading >= 0 and heading < 360),
  tiles jsonb check (tiles is null or jsonb_typeof(tiles) = 'array'),
  -- Off for a spot removed from data/locations.json; kept so old games still have their answers.
  active boolean not null default true
);

comment on table public.locations is
  'Every spot a round can be played at. Secret: only the game functions read it.';

create table public.games (
  id uuid primary key default gen_random_uuid(),
  -- The signed-in player, or null for a guest.
  player uuid references auth.users (id) on delete cascade,
  rounds int not null check (rounds between 1 and 10),
  started_at timestamptz not null default now(),
  -- Set with the last guess.
  finished_at timestamptz,
  total int check (total between 0 and rounds * 5000)
);

create table public.game_rounds (
  game_id uuid not null references public.games (id) on delete cascade,
  round int not null check (round >= 1),
  location_id text not null references public.locations (id),
  -- Empty until the round is guessed.
  guess_lat double precision,
  guess_lng double precision,
  distance_m double precision,
  points int check (points between 0 and 5000),
  guessed_at timestamptz,
  primary key (game_id, round)
);

create index games_player_rounds_idx on public.games (player, rounds) where finished_at is not null;

-- Row-level security with no policies, and no grants: anon and authenticated can't touch these
-- tables at all. The functions below run as their owner instead.
alter table public.locations enable row level security;
alter table public.games enable row level security;
alter table public.game_rounds enable row level security;
revoke all on table public.locations, public.games, public.game_rounds from anon, authenticated;

-- The scoring in src/scoring.ts, which these must match: haversine distance on a sphere of the
-- mean Earth radius, then full points within 10 m, falling off by a factor of e every 150 m.
create function public.distance_meters(lat1 double precision, lng1 double precision,
                                       lat2 double precision, lng2 double precision)
returns double precision
language sql immutable strict parallel safe
set search_path = ''
as $$
  select 2 * 6371008.8 * asin(least(1, sqrt(
    sin(radians(lat2 - lat1) / 2) ^ 2
    + cos(radians(lat1)) * cos(radians(lat2)) * sin(radians(lng2 - lng1) / 2) ^ 2)));
$$;

create function public.score_for_distance(meters double precision)
returns int
language sql immutable strict parallel safe
set search_path = ''
as $$
  -- Rounded as numeric, which rounds halves up like JavaScript's Math.round does for these
  -- non-negative scores; round() on a double rounds halves to even instead.
  select case when meters <= 10 then 5000
              else round((5000 * exp(-(meters - 10) / 150))::numeric)::int end;
$$;

-- Starts a game of `round_count` rounds (fewer if there aren't that many spots) for whoever calls
-- it: the signed-in player, or a guest. Returns the game's id and, for each round, only what the
-- player needs to look around: the photo, its heading, and its tiles.
create function public.start_game(round_count int)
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

  insert into public.games (player, rounds) values (auth.uid(), round_count)
  returning id into new_id;

  insert into public.game_rounds (game_id, round, location_id)
  select new_id, row_number() over (), id
  from (select id from public.locations where active order by random() limit round_count) as l;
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

-- Scores the guess for round `round_number` of a game and reveals where that round was. Only the
-- player who started a game can guess in it; a guest's game is open to whoever has its id, which
-- is unguessable. Asking again for a round already guessed returns the same result instead of
-- scoring it twice, so a retry after a dropped connection is safe.
create function public.submit_guess(game_id uuid, round_number int,
                                    guess_lat double precision, guess_lng double precision)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  g public.games;
  r public.game_rounds;
  l public.locations;
  next_round int;
begin
  select * into g from public.games where id = game_id for update;
  if not found or (g.player is not null and g.player is distinct from auth.uid()) then
    raise exception 'no such game' using errcode = 'P0002';
  end if;

  select * into r from public.game_rounds gr where gr.game_id = g.id and gr.round = round_number;
  if not found then
    raise exception 'no such round' using errcode = 'P0002';
  end if;

  if r.guessed_at is null then
    select min(gr.round) into next_round
    from public.game_rounds gr where gr.game_id = g.id and gr.guessed_at is null;
    if round_number <> next_round then
      raise exception 'round % is next', next_round using errcode = '22023';
    end if;
    if guess_lat is null or guess_lng is null
       or guess_lat not between -90 and 90 or guess_lng not between -180 and 180 then
      raise exception 'guess must be a point on the map' using errcode = '22023';
    end if;

    select * into l from public.locations where id = r.location_id;
    update public.game_rounds gr
    set guess_lat = submit_guess.guess_lat,
        guess_lng = submit_guess.guess_lng,
        distance_m = public.distance_meters(submit_guess.guess_lat, submit_guess.guess_lng,
                                            l.lat, l.lng),
        points = public.score_for_distance(
          public.distance_meters(submit_guess.guess_lat, submit_guess.guess_lng, l.lat, l.lng)),
        guessed_at = now()
    where gr.game_id = g.id and gr.round = round_number
    returning * into r;

    if round_number = g.rounds then
      update public.games
      set finished_at = now(),
          total = (select sum(gr.points) from public.game_rounds gr where gr.game_id = g.id)
      where id = g.id;
    end if;
  else
    select * into l from public.locations where id = r.location_id;
  end if;

  return jsonb_build_object(
    'locationId', l.id,
    'locationName', l.name,
    'actual', jsonb_build_object('lat', l.lat, 'lng', l.lng),
    'guess', jsonb_build_object('lat', r.guess_lat, 'lng', r.guess_lng),
    'distanceMeters', r.distance_m,
    'points', r.points);
end;
$$;

-- Only the two game functions are for the app. Supabase grants new functions to everyone by
-- default, so take that back first.
revoke execute on function public.start_game(int),
  public.submit_guess(uuid, int, double precision, double precision) from public;
grant execute on function public.start_game(int),
  public.submit_guess(uuid, int, double precision, double precision) to anon, authenticated;
