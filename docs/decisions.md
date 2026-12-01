# Decisions

A running log of project decisions. Add an entry when the team settles something, so nobody has to
dig through chat history later.

## Decided

| Date       | Decision                                                                      | Notes                                                                             |
| ---------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| 2026-10-01 | Target platform is a web app                                                  | Runs in the browser on laptop and phone                                           |
| 2026-10-01 | Raw 360 photos are not committed to the repo                                  | Too large for git; `photos/` is ignored                                           |
| 2026-10-06 | Frontend is React with TypeScript                                             | Backend still open (see below)                                                    |
| 2026-10-06 | Guess map is Leaflet with OpenStreetMap tiles                                 | No API key or cost; OSM tiles require attribution and light use                   |
| 2026-10-06 | Scoring: 5000 max, full points within 10 m, then exponential decay over 150 m | About 3800 at 50 m, 1400 at 200 m, 0 past 1.4 km; constants in `src/scoring.ts`   |
| 2026-10-08 | Web-sized photos are committed in `public/photos/` and deploy with the app    | About 1.5 MB each, GPS stripped by `npm run photos:web`; revisit past ~100 photos |
| 2026-10-08 | Location data lives in `data/locations.json` in the repo                      | Generated from photo GPS by `npm run photos:locations`, names filled in by hand   |
| 2026-10-08 | The app is hosted on GitLab Pages and deploys on every push to `main`         | The `pages` job in `.gitlab-ci.yml`; no API keys needed                           |
| 2026-10-14 | 360 viewer is Photo Sphere Viewer                                             | Drag, pinch, and scroll zoom; MIT; loads with the first panorama, not on Home     |
| 2026-10-22 | Rounds per game: 3, 5, or 10 (default 5), picked before each game             | On the settings screen; capped at the location count; remembered                  |
| 2026-10-22 | Backend is Supabase; the app stays static on GitLab Pages                     | Comparison and plan in `docs/backend.md` (#29)                                    |
| 2026-10-22 | Sign-in is optional; signed-in players get a profile                          | Profile holds a display name and settings; guests play as before                  |
| 2026-10-22 | Add a leaderboard, scored by Supabase, not the browser                        | Ranked separately for 3, 5, and 10 rounds; signed-in players only                 |
| 2026-10-28 | Served photos get random names, not names of the spot                         | Given once by `npm run photos:locations` (#31)                                    |
| 2026-10-29 | No shared folder for original photos                                          | Whoever takes a photo keeps the original and runs the pipeline (#18)              |
| 2026-10-29 | The team works on GitHub; GitLab is a copy updated daily at 9:30 am           | GitLab is down often and off campus; `mirror` job, see `docs/mirror.md`           |
| 2026-11-12 | Players sign in with Google, UD or personal account                           | Display name starts as the first name and can be changed; see `docs/backend.md`   |
| 2026-11-17 | Supabase scores every game; the browser only gets photos                      | Answers leave the bundle in Supabase builds (#31); see Weak spots below           |
| 2026-11-17 | The leaderboard ranks each player's best game                                 | Per round count; ties share a rank, first to reach it listed first (#58)          |

## Weak spots in hiding answers (#31)

With Supabase scoring the games, the answers are no longer in the app, but a determined player can
still find some:

- **The public GitLab repo.** `data/locations.json` has every name and coordinate, and the GitLab
  project is public, so anyone can read it there. Making the project private (with the TA as a
  member) closes this; the GitHub copy is already private.
- **Remembering photos.** A photo keeps its random name across games, so a player who has seen
  one's answer, by guessing once, knows it the next time it comes up. Fixing this needs a new name
  per game, served through Supabase rather than GitLab Pages.
- **A Supabase project that isn't set up.** A build without the `VITE_SUPABASE_*` variables plays
  from `data/locations.json` in the browser. The live site needs them set in GitLab's CI/CD
  variables.

## Open

- **Game modes**: time limits (#25), playing by campus area (#23), movement between linked panoramas.
- **3D campus**: whether it's part of the project, GPL code, hero areas, scale, purchases and
  hosting (D1–D6 in [3d-campus-plan.md](3d-campus-plan.md)).
