// Brings GitLab's issues, labels, milestones and issue comments in line with GitHub, where the team
// works. Runs from the scheduled `mirror` job in .gitlab-ci.yml, after it mirrors the code; see
// docs/mirror.md. Never deletes anything on GitLab, and only writes what changed.
//
// Usage: GITHUB_TOKEN=... GITLAB_TOKEN=... node scripts/mirror-to-gitlab.ts [--dry-run]

import {
  gitlabNote,
  isCopiedFromGitLab,
  issueChanges,
  matchIssues,
  mirroredCommentId,
  type GitHubComment,
  type GitHubIssue,
  type GitLabIssue,
  type GitLabIssueFields,
  type MirrorContext,
} from './mirror.ts';

const dryRun = process.argv.includes('--dry-run');
const githubRepo = process.env.GITHUB_REPO ?? 'rkdhruv/udelawhere';
const gitlabProject = process.env.CI_PROJECT_PATH ?? 'dhruvpat/udelawhere';
const gitlabApi = `${process.env.CI_API_V4_URL ?? 'https://gitlab.eecis.udel.edu/api/v4'}/projects/${encodeURIComponent(gitlabProject)}`;
const githubApi = `https://api.github.com/repos/${githubRepo}`;

const { GITHUB_TOKEN, GITLAB_TOKEN } = process.env;
if (!GITHUB_TOKEN || !GITLAB_TOKEN) {
  console.error('error: set GITHUB_TOKEN and GITLAB_TOKEN (see docs/mirror.md)');
  process.exit(1);
}
const githubHeaders = {
  Authorization: `Bearer ${GITHUB_TOKEN}`,
  Accept: 'application/vnd.github+json',
};
const gitlabHeaders = { 'PRIVATE-TOKEN': GITLAB_TOKEN };

async function request(
  method: string,
  url: string,
  headers: Record<string, string>,
  body?: object,
) {
  const response = await fetch(url, {
    method,
    headers: body ? { ...headers, 'Content-Type': 'application/json' } : headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    throw new Error(`${method} ${url}: ${response.status} ${await response.text()}`);
  }
  return response;
}

/** Every page of a list, following the Link headers both APIs send. */
async function getAll<T>(url: string, headers: Record<string, string>): Promise<T[]> {
  const items: T[] = [];
  let next: string | undefined = `${url}${url.includes('?') ? '&' : '?'}per_page=100`;
  while (next) {
    const response = await request('GET', next, headers);
    items.push(...((await response.json()) as T[]));
    next = /<([^>]+)>;\s*rel="next"/.exec(response.headers.get('link') ?? '')?.[1];
  }
  return items;
}

/** Writes to GitLab, or only logs them with --dry-run. */
async function gitlab<T = unknown>(method: string, path: string, body: object, what: string) {
  console.log(`${dryRun ? '[dry run] ' : ''}${what}`);
  if (dryRun) return undefined;
  return (await (await request(method, `${gitlabApi}/${path}`, gitlabHeaders, body)).json()) as T;
}

const describe = (fields: GitLabIssueFields) =>
  Object.keys(fields)
    .map((key) => (key === 'state_event' ? fields.state_event : key.replace(/_ids?$/, '')))
    .join(', ');

const [githubIssues, githubLabels, githubMilestones, githubComments] = await Promise.all([
  getAll<GitHubIssue>(`${githubApi}/issues?state=all`, githubHeaders),
  getAll<{ name: string; color: string; description: string | null }>(
    `${githubApi}/labels`,
    githubHeaders,
  ),
  getAll<{ title: string; description: string | null; due_on: string | null; state: string }>(
    `${githubApi}/milestones?state=all`,
    githubHeaders,
  ),
  getAll<GitHubComment & { issue_url: string }>(`${githubApi}/issues/comments`, githubHeaders),
]);
const [gitlabIssues, gitlabLabels, gitlabMilestones] = await Promise.all([
  getAll<GitLabIssue>(`${gitlabApi}/issues?scope=all`, gitlabHeaders),
  getAll<{ name: string }>(`${gitlabApi}/labels`, gitlabHeaders),
  getAll<{
    id: number;
    title: string;
    description: string;
    due_date: string | null;
    state: string;
  }>(`${gitlabApi}/milestones`, gitlabHeaders),
]);

// Labels: add the ones GitLab is missing. Boards are built from labels, so this keeps them working.
const haveLabels = new Set(gitlabLabels.map((label) => label.name));
for (const label of githubLabels) {
  if (haveLabels.has(label.name)) continue;
  await gitlab(
    'POST',
    'labels',
    { name: label.name, color: `#${label.color}`, description: label.description ?? '' },
    `add label ${label.name}`,
  );
}

// Milestones, matched by title.
const milestones = new Map(gitlabMilestones.map((milestone) => [milestone.title, milestone.id]));
for (const milestone of githubMilestones) {
  const want = {
    description: milestone.description ?? '',
    due_date: milestone.due_on?.slice(0, 10) ?? null,
  };
  const current = gitlabMilestones.find((existing) => existing.title === milestone.title);
  const closed = milestone.state === 'closed';
  if (!current) {
    const made = await gitlab<{ id: number }>(
      'POST',
      'milestones',
      { title: milestone.title, ...want },
      `add milestone ${milestone.title}`,
    );
    if (made) milestones.set(milestone.title, made.id);
    if (made && closed) {
      await gitlab('PUT', `milestones/${made.id}`, { state_event: 'close' }, '  and close it');
    }
    continue;
  }
  const changes: Record<string, unknown> = {};
  if ((current.description ?? '') !== want.description) changes.description = want.description;
  if (current.due_date !== want.due_date) changes.due_date = want.due_date;
  if ((current.state === 'closed') !== closed) changes.state_event = closed ? 'close' : 'activate';
  if (Object.keys(changes).length > 0) {
    await gitlab(
      'PUT',
      `milestones/${current.id}`,
      changes,
      `update milestone ${milestone.title}: ${Object.keys(changes).join(', ')}`,
    );
  }
}

// Issues. New ones are created first, so references between issues can use GitLab numbers.
const context: MirrorContext = {
  repoUrl: `https://github.com/${githubRepo}`,
  issues: matchIssues(githubIssues, gitlabIssues),
  pullRequests: new Set(githubIssues.filter((issue) => issue.pull_request).map((i) => i.number)),
};
const issues = githubIssues.filter((issue) => !issue.pull_request);
const byNumber = new Map(gitlabIssues.map((issue) => [issue.iid, issue]));
for (const issue of issues) {
  if (context.issues.has(issue.number)) continue;
  const made = await gitlab<GitLabIssue>(
    'POST',
    'issues',
    { title: issue.title },
    `add issue for GitHub #${issue.number}: ${issue.title}`,
  );
  if (made) {
    context.issues.set(issue.number, made.iid);
    byNumber.set(made.iid, made);
  }
}
for (const issue of issues) {
  const number = context.issues.get(issue.number);
  if (number === undefined) continue; // Only in a dry run, where nothing was created.
  const changes = issueChanges(issue, byNumber.get(number), context, milestones);
  if (Object.keys(changes).length === 0) continue;
  await gitlab(
    'PUT',
    `issues/${number}`,
    changes,
    `update #${number} (GitHub #${issue.number}): ${describe(changes)}`,
  );
}

// Comments. Ones that came from GitLab in the first place are skipped.
const comments = githubComments.filter((comment) => !isCopiedFromGitLab(comment));
const commentsByIssue = Map.groupBy(comments, (comment) =>
  Number(comment.issue_url.split('/').pop()),
);
for (const [githubNumber, issueComments] of commentsByIssue) {
  const number = context.issues.get(githubNumber);
  if (number === undefined) continue; // A pull request, or an issue a dry run didn't create.
  const notes = await getAll<{ id: number; body: string }>(
    `${gitlabApi}/issues/${number}/notes`,
    gitlabHeaders,
  );
  const noteFor = new Map(notes.map((note) => [mirroredCommentId(note.body), note]));
  for (const comment of issueComments) {
    const body = gitlabNote(comment, context);
    const note = noteFor.get(comment.id);
    if (!note) {
      await gitlab('POST', `issues/${number}/notes`, { body }, `add comment on #${number}`);
    } else if (note.body !== body) {
      await gitlab(
        'PUT',
        `issues/${number}/notes/${note.id}`,
        { body },
        `update comment on #${number}`,
      );
    }
  }
}

console.log(`${issues.length} GitHub issues checked against GitLab${dryRun ? ' (dry run)' : ''}.`);
