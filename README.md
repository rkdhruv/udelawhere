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

The web app is scaffolded with React, TypeScript, and Vite, with placeholder pages for the Home,
Game, Round result, and Final summary screens. The guess map will be Leaflet with OpenStreetMap; see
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

## Scripts

| Command                | What it does                      |
| ---------------------- | --------------------------------- |
| `npm run dev`          | Start the Vite dev server         |
| `npm run build`        | Build for production into `dist/` |
| `npm run preview`      | Serve the production build        |
| `npm run lint`         | Lint with ESLint                  |
| `npm run typecheck`    | Type-check TypeScript with `tsc`  |
| `npm test`             | Run unit tests with Vitest        |
| `npm run format`       | Format everything with Prettier   |
| `npm run format:check` | Check formatting without writing  |
| `npm run check`        | Lint, typecheck, and format check |

## Layout

```
.github/   GitHub CI workflow, PR and issue templates
data/      Location data (example entry shape in locations.example.json)
docs/      Decisions log and photo capture guide
photos/    Local 360 photos (ignored by git)
src/       App code: entry point, routes, and scoring
  pages/   One component per screen
```

Screens are routed in `src/App.tsx`, with their paths in `src/routes.ts`.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the branching and pull request workflow, and
[docs/photo-capture.md](docs/photo-capture.md) before going out to take photos.
