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

The repo is scaffolded with tooling and docs only. The frontend will be React with TypeScript and
the guess map Leaflet with OpenStreetMap; see [docs/decisions.md](docs/decisions.md) for what is
decided and what is still open.

## Getting started

Requires Node 24 (see `.nvmrc`).

```sh
git clone https://github.com/rkdhruv/udelawhere.git
cd udelawhere
npm install
npm run check
```

## Scripts

| Command                    | What it does                                |
| -------------------------- | ------------------------------------------- |
| `npm run lint`             | Lint with ESLint                            |
| `npm run typecheck`        | Type-check TypeScript with `tsc`            |
| `npm test`                 | Run unit tests with Vitest                  |
| `npm run photos:locations` | Update `data/locations.json` from photo GPS |
| `npm run photos:web`       | Build web-sized photos in `public/photos/`  |
| `npm run format`           | Format everything with Prettier             |
| `npm run format:check`     | Check formatting without writing            |
| `npm run check`            | Lint, typecheck, and format check           |

## Adding photos

1. Copy the original photos into `photos/` (ignored by git), named after the spot in kebab-case,
   e.g. `memorial-hall-steps.jpg`. The file name becomes the location id.
2. `npm run photos:locations` reads each photo's GPS and capture time into `data/locations.json`.
   New photos are added with a placeholder name; fill in `name` and `capturedBy` by hand. It
   warns about photos without GPS and never overwrites names, notes, or indoor coordinates.
3. `npm run photos:web` writes a 4096 x 2048 copy of each photo with all metadata (including GPS)
   stripped to `public/photos/`, which the app serves. Only new or changed photos are rebuilt;
   add `-- --force` to rebuild everything.
4. Commit `data/locations.json` and the new files in `public/photos/`.

See [docs/photo-capture.md](docs/photo-capture.md) for taking the photos and handling indoor
spots.

## Layout

```
.github/   CI workflow, PR and issue templates
data/      Location data (example entry shape in locations.example.json)
docs/      Decisions log and photo capture guide
photos/    Local 360 photos (ignored by git)
public/    Static files served by the app, including web-sized photos
scripts/   Photo pipeline: GPS extraction and web image builds
src/       Game code (scoring so far)
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the branching and pull request workflow, and
[docs/photo-capture.md](docs/photo-capture.md) before going out to take photos.
