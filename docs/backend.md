# Backend

Why UDelaWhere needs a backend, which one we picked, and how the pieces fit. Decided in #29.

## Why a static site is no longer enough

- **Leaderboard**: scores from every player have to be stored somewhere shared.
- **Profiles**: a player's settings should follow them between devices.
- **Fair play (#31)**: a static site has to ship every answer to the browser, where anyone can read
  it in dev tools. That also makes any leaderboard meaningless, since a score can be faked.

## Options compared

|                      | Stay fully static           | Supabase (hosted)                                     | Our own server on university hosting              |
| -------------------- | --------------------------- | ----------------------------------------------------- | ------------------------------------------------- |
| Cost                 | Free                        | Free tier; paid plans if we outgrow it                | Free if UD provides it                            |
| Setup effort         | None                        | Low: database, sign-in, and server functions built in | High: write, deploy, and run the server ourselves |
| Works with Pages     | Yes                         | Yes, the app calls it from the browser                | Yes, but needs CORS and its own deploys           |
| Leaderboard          | No                          | Yes                                                   | Yes                                               |
| Accounts and privacy | No accounts, nothing stored | Built-in sign-in; emails stay in Supabase Auth        | We build sign-in and store emails ourselves       |
| Hiding answers       | No                          | Yes, with a server function that scores guesses       | Yes                                               |

Firebase offers much the same as Supabase. One difference that suits us: Supabase is plain Postgres,
so leaderboard rankings are ordinary SQL queries.

## Decision: Supabase

The app stays a static site on GitHub Pages and GitLab Pages and talks to Supabase from the browser
with `supabase-js`. The project URL and publishable key are public by design and come in at build
time as `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (GitHub and GitLab CI variables).
Every table has row-level security, so the key alone can only do what the rules allow.

### Sign-in

- Players sign in with Google, from the top of Home. Any Google account works: UD accounts are
  Google accounts, and a personal one lets visitors and alumni play too. Google asks which account
  to use every time, since many players have both.
- The app uses the PKCE flow: Google sends the player back to Home with a one-time code, which
  supabase-js trades for a session. Sign-out is for this device only.
- supabase-js (about 56 kB gzipped) loads only for players who sign in or have signed in before,
  so guests never download it (`src/account.ts`).
- A build without the two `VITE_SUPABASE_*` variables has no sign-in at all and plays as before.

### Profiles

- Signing in is optional. Guests play as they do today, with settings in `localStorage`.
- Signed-in players get a row in `profiles`: a display name shown on the leaderboard, and their
  settings in the same shape as `GameSettings` in `src/settings.ts`, so new settings (area #23, timer
  #25) need no schema change.
- The app creates the row on first sign-in, copying the settings already in `localStorage`. On
  later sign-ins the profile's settings win and are copied to the device, so they follow the
  player. Changing a setting saves it to both.
- The display name starts as the player's first name from Google, so their full name isn't public
  unless they choose it, and can be changed on the Profile screen (1-24 characters).
- Only the display name is public. Emails stay in Supabase Auth and are never shown.
- Schema and policies: `supabase/migrations/20261112000000_profiles.sql`. Players can read, create,
  and update only their own row; guests can't touch the table. The leaderboard (#58) shows display
  names through a view or function of its own, not by opening up `profiles`.

### Saved games (#67)

- A signed-in player's finished games are saved to their account, so Home's personal bests and
  recent games, and the summary's "New personal best", are the same on every device. Guests keep
  their games in this browser, as before.
- They live in `game_history` (`supabase/migrations/20261203000000_game_history.sql`): one row per
  game with when it ended, the round count, and the points per round. Players can read, add, and
  delete only their own rows, and never change one. Deleting the account deletes them too.
- The browser reports these games, so **they never count on the leaderboard**, which reads only
  `games`. A signed-in player's game is in both tables: `games` as Supabase scored it, and
  `game_history` as their own record. Keeping them apart means the leaderboard's rules never have
  to trust anything the browser sends.
- A game is told apart by when it ended, to the millisecond (the key is `(player, played_at)`), and
  saving one already there is skipped, so a retry never makes a duplicate.
- How the app keeps them in step (`src/playerHistory.ts`):
  - **On sign-in** (and on each page load while signed in), the guest games in this browser are
    saved to the account and move into it: they're uploaded once, and never to a second player who
    signs in here later. Then the account's games from other devices are merged in, with the same
    keep-rules as before (`MAX_GAMES`, never dropping a best or a perfect game).
  - **A finished game** goes into the account's copy on this device at once, then is saved to
    Supabase. Finishing never waits on Supabase: if saving fails, the game waits here and goes with
    the next game or page load.
  - **Signing out** takes the account's games off this device, unless some are still waiting to be
    saved; those stay until that player signs in here again.
  - **Clear history** on Home deletes a signed-in player's games from their account on every
    device.

### Leaderboard

- Only games scored by Supabase count. A score the browser reports is never trusted: the board
  reads the `games` table, which only `start_game` and `submit_guess` write.
- Games of 3, 5, and 10 rounds are ranked separately, since their totals don't compare. A game cut
  short because there weren't enough spots is on no board.
- Only Mixed games are ranked (#69). Easy and Hard play a third of the spots each, so their totals
  don't compare with everyone else's.
- Only signed-in players appear, each once, with their best game; guests see the board but aren't
  on it. Equal totals share a rank and are listed by who reached them first.
- `leaderboard(round_count, max_rows)` (`supabase/migrations/20261117000001_leaderboard.sql`)
  returns the top 20 by default, with each player's display name, total, when they reached it, and
  `is_you` for the player asking. Anyone can call it; it shows nothing else from `profiles`.
- In the app, `fetchLeaderboard(rounds)` in `src/leaderboard.ts` calls it, and `hasLeaderboard`
  says whether this build has one (only with a Supabase project).

### Difficulty (#69)

- Settings offers Easy, Mixed, and Hard. Mixed plays every spot, as games always have, and is the
  default. Easy plays the easiest third of the spots and Hard the hardest third, by each spot's
  `expectedScore` from the team's playtests (#59; how to record them is in the README).
- Only spots with at least 5 playtest guesses (`MIN_PLAYS`) count. Every other spot, and the middle
  third, plays only in Mixed. Until the playtests measure at least three spots, Easy and Hard have
  none and are greyed out in Settings ("Needs more playtests"). A round choice a difficulty can't
  fill is greyed out the same way ("Needs more easy locations").
- The split is worked out in one place, `src/difficulty.ts`, and used three times: by the browser's
  own game server (`src/localGames.ts`), by the build for the counts Settings shows
  (`__DIFFICULTY_SPOTS__` in `vite.config.ts`), and by `npm run db:locations`, which writes each
  spot's `difficulty` (`easy`, `hard`, or null) into Supabase's `locations` table for `start_game`.
  So after new playtests, run `npm run playtests`, commit, and **run `db:locations` again**, or
  Supabase keeps the old split.
- Every game records its difficulty: `games.difficulty`, the saved game in `game_history`, and the
  game in the browser. Personal bests are kept per rounds and difficulty ("5 rounds, Easy" on Home),
  and the summary and share text say which difficulty was played.
- Schema: `supabase/migrations/20261203000002_difficulty.sql`.

### Hiding answers (#31)

- The answers live in Supabase's `locations` table, which players can't read. The browser plays
  through two database functions (`supabase/migrations/20261117000000_games.sql`):
  - `start_game(round_count, difficulty)` picks the spots and returns, for each round, only the
    photo's random file name, its compass heading, and its tile levels. `difficulty` is `easy`,
    `mixed` (the default), or `hard`; see "Difficulty" below.
  - `submit_guess(game_id, round_number, guess_lat, guess_lng)` scores a guess and only then
    returns that round's spot, name and coordinates. Rounds go in order, each is scored once (asking
    again returns the same result), and a signed-in player's game takes guesses only from them.
- The scoring there matches `src/scoring.ts`; `npm run test:db` checks it against values from the
  app's own functions.
- The app calls the functions with plain `fetch` (`src/supabaseGames.ts`), so guests still never
  download supabase-js. A build with the two `VITE_SUPABASE_*` variables plays only this way, and
  leaves `data/locations.json` out of the bundle entirely (`src/gameServer.ts`). A build without
  them (local dev, CI checks) plays from `data/locations.json` in the browser as before.
- Photo file names served to players are random, so they don't describe the spot either.
- What's still open to a determined player is under "Weak spots" in `docs/decisions.md`.

### What we store, and deleting it (#68)

What Supabase keeps about a signed-in player, all of it tied to their Supabase Auth user:

| What                                                     | Where                                           | Who can see it                                               |
| -------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------ |
| Google email, name, and sign-in details                  | Supabase Auth (`auth.users`, `auth.identities`) | Only the team, in the Supabase dashboard                     |
| Display name and settings                                | `profiles`                                      | The player; the display name is on the leaderboard           |
| Games Supabase scored: spots, guesses, distances, points | `games`, `game_rounds`                          | Nobody through the app; the best total is on the leaderboard |
| Saved games: when each ended, and points per round       | `game_history`                                  | The player                                                   |

Guests' games are scored in `games` too, with no player, so nothing ties them to a person.

**Deleting an account.** _Delete account_ on the Profile screen calls `delete_account()`
(`supabase/migrations/20261203000001_delete_account.sql`), which deletes the caller's Supabase
Auth user. Every table above references `auth.users` with `on delete cascade`, so the profile,
scored games (and so the leaderboard entry), and saved games all go in the same transaction. If it
fails, nothing is deleted and the player stays signed in. Only a signed-in player can call it, and
only for themselves; the browser can't delete Auth users on its own.

Afterwards the app forgets the account on this device and signs out, and the player plays on as a
guest. The confirmation lets them keep their games in this browser as a guest's; otherwise those
are cleared too. Settings stay on the device, as after any sign-out. Signing in with Google again
later starts a new, empty account.

A team member can also delete a player by hand, such as when asked by email: _Authentication_ >
_Users_ in the Supabase dashboard, then _Delete user_ on their row. The same cascade applies. Any
new table that stores something about a player must reference `auth.users` with `on delete cascade`
too, and be added to the table above.

## Setting up the Supabase project

Done once per project. Run the SQL in `supabase/migrations/` in order, then:

1. **Google client.** In the [Google Cloud console](https://console.cloud.google.com/), create a
   project, then under _APIs & Services_:
   - _OAuth consent screen_: user type External, app name UDelaWhere, and the scopes `openid`,
     `email`, and `profile` only (these need no review by Google). Publish the app, or only the
     test users listed there can sign in.
   - _Credentials_ > _Create credentials_ > _OAuth client ID_, type Web application. Authorized
     redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`, from the Google provider
     page in Supabase.
2. **Supabase provider.** _Authentication_ > _Sign In / Providers_ > Google: turn it on and paste
   the client ID and secret.
3. **Redirect URLs.** _Authentication_ > _URL Configuration_: set the site URL to
   `https://rkdhruv.github.io/udelawhere/`, and add it,
   `https://pages.eecis.udel.edu/udelawhere-0f486a/` and `http://localhost:5173/` to the redirect
   URLs. Supabase only sends players back to URLs listed there.
4. **Keys.** _Project Settings_ > _API Keys_ has the publishable key (`sb_publishable_...`); the
   project URL is under _Data API_. Put both in `.env.local` for `npm run dev` (see `.env.example`),
   and as `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for the deployed sites: on GitHub
   under _Settings_ > _Secrets and variables_ > _Actions_ > _Variables_ (GitHub Pages), and on
   GitLab under _Settings_ > _CI/CD_ > _Variables_ (GitLab Pages). Never use the secret key in the
   app.
5. **Locations.** Run `npm run --silent db:locations | pbcopy` and paste the output into the
   SQL editor. It loads `data/locations.json` and `data/tiles.json` into the `locations` table, and
   is safe to run again: do so whenever locations are added or changed, or after new playtests,
   or new spots won't come up in games and Easy and Hard keep their old spots. Spots no longer in the file are turned off, not deleted, so old games keep their
   answers.

The database tests (`npm run test:db`) run the migrations on a throwaway Postgres with a stand-in
for Supabase's roles and `auth.uid()` (`supabase/tests/supabase-shim.sql`). They need Postgres
installed (`brew install postgresql@16`); CI runs them in the `db` job.

## Still open

- **Pausing**: a free Supabase project pauses after a week with no activity and has to be restored
  from the dashboard. Fine during the semester; worth planning for over breaks and before demos.
