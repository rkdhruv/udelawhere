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

## Open

- **Backend**: whether we need a separate backend, or whether a static frontend is enough.
- **Originals**: which shared folder holds the full-size originals (with GPS) so everyone can
  rebuild the web photos.
- **Accounts**: whether players log in, and whether there is a leaderboard.
- **Game modes**: time limits (#24), playing by campus area (#22), movement between linked panoramas.
