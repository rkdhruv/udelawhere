-- Games saved to an account (#67): each player sees and changes only their own, a game saved twice
-- is kept once, bad games are refused, and none of them reach the leaderboard. Each check raises an
-- exception when it fails, which stops `npm run test:db`.
begin;

insert into auth.users (id) values
  ('00000000-0000-0000-0000-0000000000b1'), ('00000000-0000-0000-0000-0000000000b2');
insert into public.profiles (id, display_name) values
  ('00000000-0000-0000-0000-0000000000b1', 'Eve'), ('00000000-0000-0000-0000-0000000000b2', 'Flo');

-- Eve saves two games, then saves one of them again, as the app does when a reply was lost. The
-- player column fills itself in.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', true);
set local role authenticated;
insert into public.game_history (played_at, rounds, points) values
  ('2026-12-01T10:00:00.123Z', 3, '{5000,5000,5000}'),
  ('2026-12-02T10:00:00.456Z', 1, '{42}');
insert into public.game_history (player, played_at, rounds, points) values
  ('00000000-0000-0000-0000-0000000000b1', '2026-12-01T10:00:00.123Z', 3, '{5000,5000,5000}')
  on conflict (player, played_at) do nothing;
create temp table eve_sees as select * from public.game_history;
reset role;

do $$
begin
  assert (select count(*) from eve_sees) = 2, 'a game saved twice is kept once';
  assert (select played_at from eve_sees where rounds = 3) = '2026-12-01T10:00:00.123Z',
    'the time is kept to the millisecond';
end $$;

-- Flo can't see, save as, or delete Eve's games.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b2', true);
set local role authenticated;
create temp table flo_sees as select * from public.game_history;
delete from public.game_history where player = '00000000-0000-0000-0000-0000000000b1';
do $$
begin
  begin
    insert into public.game_history (player, played_at, rounds, points)
    values ('00000000-0000-0000-0000-0000000000b1', now(), 1, '{1}');
    raise exception 'Flo saved a game as Eve';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.game_history set points = '{5000}';
    raise exception 'a player could change a saved game';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

do $$
begin
  assert not exists (select 1 from flo_sees), 'Flo sees nobody else''s games';
  assert (select count(*) from public.game_history) = 2, 'Flo deleted nothing of Eve''s';
end $$;

-- Games that aren't valid are refused.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', true);
set local role authenticated;
do $$
declare
  bad text[] := array[
    '(2, ''{1}'')',              -- fewer points than rounds
    '(1, ''{5001}'')',           -- more than full points
    '(1, ''{-1}'')',             -- negative points
    '(1, ''{null}'')',           -- a round without points
    '(2, ''{{1},{2}}'')',        -- not a flat list
    '(11, ''{1,1,1,1,1,1,1,1,1,1,1}'')']; -- too many rounds
  game text;
begin
  foreach game in array bad loop
    begin
      execute format('insert into public.game_history (played_at, rounds, points) '
                     'select now(), r, p::int[] from (values %s) as v (r, p)', game);
      raise exception 'saved a bad game: %', game;
    exception when check_violation then null;
    end;
  end loop;
end $$;
reset role;

-- Guests can't touch the table.
select set_config('request.jwt.claim.sub', '', true);
set local role anon;
do $$
begin
  begin
    perform 1 from public.game_history;
    raise exception 'a guest could read saved games';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Eve's perfect 3-round game is on no board: only games Supabase scored are ranked.
create temp table board as select * from public.leaderboard(3);
do $$
begin
  assert not exists (select 1 from board where display_name = 'Eve'), 'saved games are not ranked';
end $$;

-- Eve clears her history; deleting her account would take it too.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', true);
set local role authenticated;
delete from public.game_history where player = '00000000-0000-0000-0000-0000000000b1';
reset role;
do $$
begin
  assert not exists (select 1 from public.game_history), 'Eve cleared her games';
end $$;

rollback;
