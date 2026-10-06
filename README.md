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

| Command                | What it does                      |
| ---------------------- | --------------------------------- |
| `npm run lint`         | Lint with ESLint                  |
| `npm run typecheck`    | Type-check TypeScript with `tsc`  |
| `npm test`             | Run unit tests with Vitest        |
| `npm run format`       | Format everything with Prettier   |
| `npm run format:check` | Check formatting without writing  |
| `npm run check`        | Lint, typecheck, and format check |

## Layout

```
.github/   CI workflow, PR and issue templates
data/      Location data (example entry shape in locations.example.json)
docs/      Decisions log and photo capture guide
photos/    Local 360 photos (ignored by git)
src/       Game code (scoring so far)
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the branching and pull request workflow, and
[docs/photo-capture.md](docs/photo-capture.md) before going out to take photos.
