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

### Leaderboard

- Only games scored by Supabase count. A score the browser reports is never trusted.
- Games of 3, 5, and 10 rounds are ranked separately, since their totals don't compare.
- Only signed-in players appear; guests see the board but aren't on it.

### Hiding answers (#31)

- Location coordinates move into a Supabase table that players can't read.
- A server function starts each game and hands back photos only. Another scores each guess and only
  then returns that round's answer.
- Photo file names served to players stop describing the spot.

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

## Still open

- **Pausing**: a free Supabase project pauses after a week with no activity and has to be restored
  from the dashboard. Fine during the semester; worth planning for over breaks and before demos.
