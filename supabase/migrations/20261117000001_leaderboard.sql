-- The leaderboard (#58): the best finished game of each signed-in player, for 3, 5, or 10 rounds.
-- Run it once in the Supabase SQL editor, or with `supabase db push`, after the games migration.
--
-- Only games Supabase scored count (start_game and submit_guess in the games migration), so a
-- score can't be made up in the browser. Guests' games are scored too, but have no player and
-- never appear. Display names come from profiles, which players otherwise can't read each other's
-- rows of; this function shows only the names.

-- The top `max_rows` (1 to 100) players for games of `round_count` rounds, best first. A player
-- appears once, with their best total and when they first reached it. Equal totals share a rank,
-- listed by who got there first. `is_you` marks the caller's own entry.
create function public.leaderboard(round_count int, max_rows int default 20)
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
      and g.rounds = round_count and g.finished_at is not null and g.player is not null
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

revoke execute on function public.leaderboard(int, int) from public;
grant execute on function public.leaderboard(int, int) to anon, authenticated;
