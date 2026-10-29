# GitLab mirror

The team works on GitHub ([rkdhruv/udelawhere](https://github.com/rkdhruv/udelawhere)): branches,
pull requests, issues and reviews all happen there. The class GitLab project
([dhruvpat/udelawhere](https://gitlab.eecis.udel.edu/dhruvpat/udelawhere)) is a copy of it, kept up
to date by the `mirror` job in `.gitlab-ci.yml`, which a pipeline schedule runs every day at
9:30 am Eastern. To sync sooner, for example to get a merge onto GitLab Pages before a demo, open
Build → Pipeline schedules and press Run on the schedule.

GitLab can't be reached from off campus, so GitHub can't push to it. The job runs on GitLab's own
runner instead and pulls from GitHub.

## What it copies

| From GitHub                    | To GitLab                                                               |
| ------------------------------ | ----------------------------------------------------------------------- |
| Every branch and tag           | The same branches and tags; branches deleted on GitHub are deleted here |
| Issues                         | Title, description, labels, assignees, milestone, open or closed        |
| Issue comments                 | Notes on the same issue, starting with who wrote them                   |
| Labels and milestones          | Added when missing; milestone descriptions, due dates and state updated |
| Pushes to `main` (via the job) | The usual GitLab pipeline, including the Pages deploy                   |

`npm run mirror` (`scripts/mirror-to-gitlab.ts`) does the issue part, and only writes what changed.
Each mirrored issue ends with a link back to its GitHub issue, which is also how the job finds it
again. Issue numbers in the text are rewritten to GitLab's numbers, pull requests become links to
GitHub, and @mentions become plain names, so the mirror never notifies anyone.

Issue numbers differ between the two from #16 on: GitHub #16 is a pull request, so GitLab #N is
GitHub #N+1 for the issues that were made on GitLab first, and new issues get whatever number
GitLab gives them. Use GitHub numbers everywhere (commits, docs, pull requests).

## What it doesn't do

- **Pull requests** don't become merge requests. Their commits arrive once they're on a branch.
- **Changes made on GitLab** to mirrored issues are overwritten on the next run. Commits pushed to
  GitLab's `main` directly make the job fail until they're removed, so don't push there.
- **Boards** aren't copied, but a GitLab board is just a label filter, so it stays accurate as long
  as the labels are used on GitHub. A new sprint's board is made by hand once (scope it to the
  sprint label, with "In progress" and "In review" columns).
- **Deletions** of issues, comments, labels and milestones, and reactions, aren't copied.

## Setup

Done once by a GitLab project owner (Dhruv) and the GitHub repo owner (also Dhruv).

1. **GitHub token.** On GitHub: Settings → Developer settings → Fine-grained tokens → Generate. Repository
   access: only `rkdhruv/udelawhere`. Permissions: Contents, Issues, Metadata and Pull requests,
   all read-only. Set the expiry past the end of the semester.
2. **GitLab token.** On the GitLab project: Settings → Access tokens → Add new token. Role
   Maintainer (so it can push to `main`), scopes `api` and `write_repository`.
3. **CI/CD variables.** Settings → CI/CD → Variables: add `GITHUB_TOKEN` and `GITLAB_TOKEN`, both
   masked and protected.
4. **Protected `main`.** Settings → Repository → Protected branches: `main` allows pushes from
   Maintainers and has "Allowed to force push" off.
5. **Schedule.** Build → Pipeline schedules → New schedule: interval `30 9 * * *`, cron timezone
   `[UTC-5] Eastern Time (US & Canada)`, target branch `main`.

To try it without changing anything, run it locally with your own tokens:

```sh
GITHUB_TOKEN=$(gh auth token) GITLAB_TOKEN=... npm run mirror -- --dry-run
```

The first real run updates every GitLab issue's description once, to add the link back to GitHub.
