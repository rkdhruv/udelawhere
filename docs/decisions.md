# Decisions

A running log of project decisions. Add an entry when the team settles something, so nobody has to
dig through chat history later.

## Decided

| Date       | Decision                                      | Notes                                                           |
| ---------- | --------------------------------------------- | --------------------------------------------------------------- |
| 2026-10-01 | Target platform is a web app                  | Runs in the browser on laptop and phone                         |
| 2026-10-01 | Raw 360 photos are not committed to the repo  | Too large for git; `photos/` is ignored                         |
| 2026-10-06 | Frontend is React with TypeScript             | Backend still open (see below)                                  |
| 2026-10-06 | Guess map is Leaflet with OpenStreetMap tiles | No API key or cost; OSM tiles require attribution and light use |

## Open

- **Backend**: whether we need a separate backend, or whether a static frontend is enough.
- **Storage**: where location data and the shared 360 images live (hosted database and file
  storage vs. something simpler).
- **360 viewer**: which library renders the panoramas (e.g. Photo Sphere Viewer, Pannellum,
  three.js).
- **Scoring**: how distance from the true location turns into points.
- **Accounts**: whether players log in, and whether there is a leaderboard.
- **Game modes**: rounds per game, time limits, movement between linked panoramas.
