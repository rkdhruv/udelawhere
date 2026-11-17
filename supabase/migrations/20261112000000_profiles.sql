-- Profiles for signed-in players (#57): a display name and their game settings. Plan in
-- docs/backend.md. Run it once in the Supabase SQL editor, or with `supabase db push`.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  -- Shown on the leaderboard. Same rules as cleanDisplayName in src/profile.ts.
  display_name text not null
    check (char_length(display_name) between 1 and 24 and display_name = btrim(display_name)),
  -- The same shape as GameSettings in src/settings.ts, so new settings need no schema change.
  -- The app ignores fields it doesn't know; the size cap keeps it from becoming free storage.
  settings jsonb not null default '{}'
    check (jsonb_typeof(settings) = 'object' and octet_length(settings::text) <= 1000),
  created_at timestamptz not null default now()
);

comment on table public.profiles is
  'One row per signed-in player, created by the app on their first sign-in.';

-- Players can read, create, and change only their own row, and never delete it (deleting the
-- account in Supabase Auth removes it). Guests can't touch the table at all.
alter table public.profiles enable row level security;

create policy "Players can read their own profile"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

create policy "Players can create their own profile"
  on public.profiles for insert to authenticated
  with check ((select auth.uid()) = id);

create policy "Players can update their own profile"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Supabase grants every table to anon and authenticated by default; narrow that to the columns
-- the app writes, so nobody can change their id or created_at.
revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;
grant insert (id, display_name, settings) on table public.profiles to authenticated;
grant update (display_name, settings) on table public.profiles to authenticated;
