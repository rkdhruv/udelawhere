# Contributing

## Workflow

1. Pick or create an issue and assign yourself.
2. Branch off `main`:
   ```sh
   git checkout main && git pull
   git checkout -b feature/short-description
   ```
3. Commit in small pieces with clear messages.
4. Run `npm run check` before pushing.
5. Open a pull request, fill in the template, and request a review from a teammate.
6. Merge once CI is green and one teammate has approved. Delete the branch after merging.

Do not push directly to `main`.

## Branch names

| Prefix     | Use for                       |
| ---------- | ----------------------------- |
| `feature/` | New functionality             |
| `fix/`     | Bug fixes                     |
| `docs/`    | Documentation only            |
| `chore/`   | Tooling, config, dependencies |

## Commit messages

Start with a short imperative summary, for example `Add scoring by distance`. Add a body if the
reason for the change is not obvious.

## Code style

Formatting is handled by Prettier and linting by ESLint, so style is not something to debate in
review. `npm run format` fixes formatting; `npm run lint` reports lint problems.

## Decisions

When the team settles a question (stack, storage, scoring, and so on), record it in
`docs/decisions.md`.
