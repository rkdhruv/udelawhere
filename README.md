# UDelaWhere

A GeoGuessr-style game for the University of Delaware campus. Players are dropped into a 360 photo
taken somewhere on campus and guess where it is on a map; the closer the guess, the higher the
score.

Senior design project.

## How it works

1. The team walks the campus and takes 360 photos.
2. Each photo's GPS metadata gives the true location.
3. The game shows a photo, the player drops a pin on the campus map, and the guess is scored by
   distance.

## Status

The web app is built with React, TypeScript, and Vite, and a full game plays end to end: Home, up to
five rounds of 360 photo and guess map, a result after each round, and a final summary with every round
on a map. Maps are Leaflet with OpenStreetMap; see
[docs/decisions.md](docs/decisions.md) for what is decided and what is still open.

## Getting started

Requires Node 24 (see `.nvmrc`).

```sh
git clone https://github.com/rkdhruv/udelawhere.git
cd udelawhere
npm install
npm run dev
```

`npm run dev` prints a local URL (http://localhost:5173 by default) and reloads as you edit. Run
`npm run check` and `npm test` before pushing.

Sign-in needs the Supabase project's URL and publishable key: copy `.env.example` to `.env.local`
and fill them in (ask a teammate, or see [docs/backend.md](docs/backend.md)). Without them the game
plays as before, just without sign-in.

## Scripts

| Command                    | What it does                                |
| -------------------------- | ------------------------------------------- |
| `npm run dev`              | Start the Vite dev server                   |
| `npm run build`            | Build for production into `dist/`           |
| `npm run preview`          | Serve the production build                  |
| `npm run lint`             | Lint with ESLint                            |
| `npm run typecheck`        | Type-check TypeScript with `tsc`            |
| `npm test`                 | Run unit tests with Vitest                  |
| `npm run test:db`          | Test the Supabase migrations on Postgres    |
| `npm run photos:locations` | Update `data/locations.json` from photo GPS |
| `npm run photos:web`       | Build web-sized photos in `public/photos/`  |
| `npm run db:locations`     | SQL that loads the locations into Supabase  |
| `npm run playtests`        | Expected score per photo from playtests     |
| `npm run validate`         | Check `data/locations.json` and its photos  |
| `npm run format`           | Format everything with Prettier             |
| `npm run format:check`     | Check formatting without writing            |
| `npm run check`            | Lint, typecheck, format check, and validate |

## Adding photos

1. Copy the original photos into `photos/` (ignored by git), named after the spot in kebab-case,
   e.g. `memorial-hall-steps.jpg`. The file name becomes the location id.
2. `npm run photos:locations` reads each photo's GPS, capture time, and heading into
   `data/locations.json`. The heading is the compass bearing of the photo's centre, which Orb
   writes as `PoseHeadingDegrees`; the game's compass needs it, and shows none without it. A
   heading already in the file is kept, so one entered by hand (see
   [docs/photo-capture.md](docs/photo-capture.md)) is never overwritten. New
   photos are added with a placeholder name; fill in `name` and `capturedBy` by hand. Each
   also gets a random `image` name, such as `photos/3f9c0a1b2d4e5f60.jpg`, so the file a player
   downloads doesn't give the spot away; it keeps that name from then on. It warns about photos
   without GPS and never overwrites names, notes, or indoor coordinates.
3. `npm run photos:web` writes a 4096 x 2048 copy of each photo with all metadata (including GPS)
   stripped to `public/photos/`, which the app serves, plus a 1024 x 512 preview (about 80 KB) to
   `public/photos/preview/` that the game shows while the full photo downloads. Photos wider than
   4096, such as Orb's 8K panoramas, are also cut into 512 x 512 tiles at full and half width in
   `public/photos/tiles/`, listed in `data/tiles.json`. For those, the game shows the preview and
   then loads only the tiles in view, at the detail the zoom needs, so the full 8K shows without
   going over the 4096 texture limit of older phones. An 8K photo's tiles take 4-9 MB. Only new
   or changed photos are rebuilt; add `-- --force` to rebuild everything.
4. `npm run validate` checks every location's fields, id, photo, and coordinates, and that every
   tile in `data/tiles.json` is there; CI runs it too.
5. Commit `data/locations.json`, `data/tiles.json`, and the new files in `public/photos/`,
   `public/photos/preview/`, and `public/photos/tiles/`.

See [docs/photo-capture.md](docs/photo-capture.md) for taking the photos and handling indoor
spots.

## Playtesting photo difficulty

Each location's `expectedScore` in `data/locations.json` is the average points the team's
playtests scored there (lower is harder), and `plays` is how many guesses that averages. To add
to it:

1. Open the game with `?playtest=<your name>` on the end of the address, on the live site or
   `npm run dev`, for example `.../udelawhere-0f486a/?playtest=dhruv`. A strip at the top shows
   it's recording. Without the flag nothing is recorded, so players never see it.
2. Play as many games as you like; every guess is kept in your browser, across visits.
3. Press **Download** in the strip, put the file in `data/playtests/`, and run `npm run playtests`.
   It averages every file there into `expectedScore` and `plays`, counts a guess downloaded twice
   once, lists the hardest and easiest photos, and warns about spots with fewer than 5 plays or 3
   testers.
4. Commit the playtest file and `data/locations.json`. **Stop** in the strip ends recording.
5. Run `npm run --silent db:locations | pbcopy` and paste it into the Supabase SQL editor, so the
   live game's Easy and Hard (#69) play the new easiest and hardest thirds. A spot needs at least
   5 plays to be in either; until three spots have that, Easy and Hard are greyed out.

Testers who took a photo or already know a spot will find it easier than players will, so
playtest the spots you didn't shoot.

## Deployment

The game is live at https://rkdhruv.github.io/udelawhere/. Every push to `main` builds the app
and publishes it to GitHub Pages, through `.github/workflows/pages.yml`, so the link always shows
the current `main`. Use it for demos.

The team works on GitHub. The class GitLab project is a copy of it, code and issues, updated every
day at 9:30 am by the `mirror` job; see [docs/mirror.md](docs/mirror.md). Its pushes to `main` also
publish to GitLab Pages, at https://pages.eecis.udel.edu/udelawhere-0f486a/, through the `pages`
job in `.gitlab-ci.yml`. That copy is up to a day behind and goes down whenever GitLab does.

Both serve the app from a subpath, so build asset and photo URLs from `import.meta.env.BASE_URL`
rather than hardcoding a leading `/`. The Supabase URL and publishable key come in at build time as
`VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`: GitHub repository variables (Settings >
Secrets and variables > Actions > Variables) for GitHub Pages, and GitLab CI/CD variables for GitLab
Pages. Any other key added later goes in the same places, never in a commit.

## Layout

```
.github/   GitHub CI workflow, PR and issue templates
data/      Location data (example entry shape in locations.example.json)
docs/      Decisions log and photo capture guide
photos/    Local 360 photos (ignored by git)
public/    Static files served by the app, including web-sized photos
scripts/   Photo pipeline: GPS extraction and web image builds
supabase/  Database schema and policies, as SQL migrations
src/       App code: entry point, routes, scoring, and sign-in
  components/  UI shared between screens, such as the campus map
  pages/   One component per screen
```

Screens are routed in `src/App.tsx`, with their paths in `src/routes.ts`.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the branching and pull request workflow, and
[docs/photo-capture.md](docs/photo-capture.md) before going out to take photos.
