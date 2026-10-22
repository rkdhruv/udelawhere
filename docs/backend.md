# Backend

Why UDelaWhere needs a backend, which one we picked, and how the pieces fit. Decided in #28.

## Why a static site is no longer enough

- **Leaderboard**: scores from every player have to be stored somewhere shared.
- **Profiles**: a player's settings should follow them between devices.
- **Fair play (#30)**: a static site has to ship every answer to the browser, where anyone can read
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

The app stays a static site on GitLab Pages and talks to Supabase from the browser with
`supabase-js`. The project URL and publishable key are public by design and come in at build time as
`VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (GitLab CI variables). Every table has
row-level security, so the key alone can only do what the rules allow.

### Profiles

- Signing in is optional. Guests play as they do today, with settings in `localStorage`.
- Signed-in players get a row in `profiles`: a display name shown on the leaderboard, and their
  settings in the same shape as `GameSettings` in `src/settings.ts`, so new settings (area #22, timer
  #24) need no schema change.
- On first sign-in, the settings already in `localStorage` are copied to the profile.
- Only the display name is public. Emails stay in Supabase Auth and are never shown.

### Leaderboard

- Only games scored by Supabase count. A score the browser reports is never trusted.
- Games of 3, 5, and 10 rounds are ranked separately, since their totals don't compare.
- Only signed-in players appear; guests see the board but aren't on it.

### Hiding answers (#30)

- Location coordinates move into a Supabase table that players can't read.
- A server function starts each game and hands back photos only. Another scores each guess and only
  then returns that round's answer.
- Photo file names served to players stop describing the spot.

## Still open

- **Sign-in method**: UD email only, Google, or email magic links.
- **Pausing**: a free Supabase project pauses after a week with no activity and has to be restored
  from the dashboard. Fine during the semester; worth planning for over breaks and before demos.
