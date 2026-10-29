// How GitHub issues, labels, milestones and comments map onto their GitLab mirror. GitHub is where
// the team works; scripts/mirror-to-gitlab.ts uses these to bring GitLab up to date.

/** The team: GitHub login, GitLab user id, and the name used instead of an @mention. */
export const TEAM: Record<string, { gitlabId: number; name: string }> = {
  rkdhruv: { gitlabId: 1078, name: 'Dhruv' },
  nathancblack: { gitlabId: 1063, name: 'Nathan' },
  marcosdiazvazquez: { gitlabId: 1080, name: 'Marcos' },
  Justarp: { gitlabId: 1306, name: 'Justin' },
  'Felix-Benz': { gitlabId: 1037, name: 'Felix' },
};

/**
 * GitHub #1-#15 existed before the repo was imported into GitLab, so they kept their numbers there.
 * Later GitLab issues were copied to GitHub with a "Copied from GitLab #N" line instead.
 */
const SAME_NUMBER_UP_TO = 15;

export interface GitHubIssue {
  number: number;
  title: string;
  body: string | null;
  state: 'open' | 'closed';
  labels: { name: string }[];
  assignees: { login: string }[];
  milestone: { title: string } | null;
  html_url: string;
  /** Present when the "issue" is a pull request, which shares the issue numbers on GitHub. */
  pull_request?: unknown;
}

export interface GitLabIssue {
  iid: number;
  title: string;
  description: string | null;
  state: 'opened' | 'closed';
  labels: string[];
  assignees: { id: number }[];
  milestone: { id: number } | null;
}

export interface GitHubComment {
  id: number;
  body: string;
  created_at: string;
  user: { login: string };
}

/** What the conversion between the two needs to know. */
export interface MirrorContext {
  /** Such as `https://github.com/rkdhruv/udelawhere`. */
  repoUrl: string;
  /** GitHub issue number to GitLab issue number, for every issue already on GitLab. */
  issues: Map<number, number>;
  /** GitHub numbers that are pull requests. */
  pullRequests: Set<number>;
}

/** The fields to send to GitLab's issue API. */
export interface GitLabIssueFields {
  title?: string;
  description?: string;
  labels?: string;
  assignee_ids?: number[];
  milestone_id?: number;
  state_event?: 'close' | 'reopen';
}

const MIRRORED_FROM = /_Mirrored from \[GitHub #(\d+)\]/;
const COPIED_FROM = /Copied from \[GitLab #(\d+)\]/;
const COPIED_FOOTER = /\s*---\s*_Copied from \[GitLab #\d+\]\([^)]*\)\._\s*$/;
const NOTE_MARKER = /<!-- github-comment: (\d+) -->/;

/**
 * Pairs each GitHub issue with the GitLab issue that mirrors it, if there is one yet: by the
 * GitLab issue's "Mirrored from" line, then by the GitHub issue's "Copied from" line, then by
 * number for the oldest issues.
 */
export function matchIssues(github: GitHubIssue[], gitlab: GitLabIssue[]): Map<number, number> {
  const matches = new Map<number, number>();
  const taken = new Set<number>();
  const pair = (githubNumber: number, gitlabNumber: number) => {
    if (matches.has(githubNumber) || taken.has(gitlabNumber)) return;
    matches.set(githubNumber, gitlabNumber);
    taken.add(gitlabNumber);
  };
  const issues = github.filter((issue) => !issue.pull_request);
  const gitlabNumbers = new Set(gitlab.map((issue) => issue.iid));

  for (const issue of gitlab) {
    const mirrored = MIRRORED_FROM.exec(issue.description ?? '');
    if (mirrored) pair(Number(mirrored[1]), issue.iid);
  }
  for (const issue of issues) {
    const copied = COPIED_FROM.exec(issue.body ?? '');
    if (copied && gitlabNumbers.has(Number(copied[1]))) pair(issue.number, Number(copied[1]));
  }
  for (const issue of issues) {
    if (issue.number <= SAME_NUMBER_UP_TO && gitlabNumbers.has(issue.number)) {
      pair(issue.number, issue.number);
    }
  }
  return matches;
}

// GitLab links left by the copy from GitLab, issue and pull request references, and @mentions.
const REFERENCE = /\[GitLab ([#!])(\d+)\]\([^)]*\)|(?<![\w&/])#(\d+)\b|(?<![\w.])@([\w-]+)/g;
// Code is left alone, so `@types/node` and `#123` in examples stay as written.
const CODE = /(```[\s\S]*?```|`[^`\n]*`)/;

/**
 * Rewrites GitHub markdown for GitLab: issue numbers become their GitLab numbers, pull requests
 * and issues not on GitLab yet become links to GitHub, and @mentions become plain names, so the
 * mirror never notifies anyone.
 */
export function convertText(text: string, context: MirrorContext): string {
  return text
    .split(CODE)
    .map((part, index) =>
      index % 2 === 1
        ? part
        : part.replace(REFERENCE, (match, gitlabSigil, gitlabNumber, issue, login) => {
            if (gitlabSigil) return `${gitlabSigil}${gitlabNumber}`;
            if (login) return TEAM[login]?.name ?? login;
            const number = Number(issue);
            const mirrored = context.issues.get(number);
            if (mirrored !== undefined) return `#${mirrored}`;
            if (context.pullRequests.has(number)) {
              return `[GitHub PR #${number}](${context.repoUrl}/pull/${number})`;
            }
            return `[GitHub #${number}](${context.repoUrl}/issues/${number})`;
          }),
    )
    .join('');
}

/** The GitLab description for a GitHub issue, ending with a link back to it. */
export function gitlabDescription(issue: GitHubIssue, context: MirrorContext): string {
  const body = convertText((issue.body ?? '').replace(COPIED_FOOTER, ''), context).trimEnd();
  const footer =
    `_Mirrored from [GitHub #${issue.number}](${issue.html_url}). ` +
    'Edit it on GitHub; changes made here are overwritten._';
  return body ? `${body}\n\n---\n${footer}` : footer;
}

/**
 * The changes that bring a GitLab issue in line with its GitHub issue, or every field for a new
 * one. Labels, assignees and milestones GitLab doesn't know are left out.
 */
export function issueChanges(
  issue: GitHubIssue,
  current: GitLabIssue | undefined,
  context: MirrorContext,
  milestones: Map<string, number>,
): GitLabIssueFields {
  const labels = issue.labels.map((label) => label.name).sort();
  const assignees = issue.assignees
    .map((assignee) => TEAM[assignee.login]?.gitlabId)
    .filter((id) => id !== undefined)
    .sort((a, b) => a - b);
  const milestone = issue.milestone ? (milestones.get(issue.milestone.title) ?? 0) : 0;
  const want = {
    title: issue.title,
    description: gitlabDescription(issue, context),
    labels: labels.join(','),
    assignee_ids: assignees,
    milestone_id: milestone,
  };
  if (!current) return want;

  const changes: GitLabIssueFields = {};
  if (current.title !== want.title) changes.title = want.title;
  if ((current.description ?? '') !== want.description) changes.description = want.description;
  if ([...current.labels].sort().join(',') !== want.labels) changes.labels = want.labels;
  const currentAssignees = current.assignees.map((assignee) => assignee.id).sort((a, b) => a - b);
  if (currentAssignees.join(',') !== assignees.join(',')) changes.assignee_ids = assignees;
  if ((current.milestone?.id ?? 0) !== milestone) changes.milestone_id = milestone;
  const closed = current.state === 'closed';
  if (closed !== (issue.state === 'closed')) changes.state_event = closed ? 'reopen' : 'close';
  return changes;
}

/** Comments that were copied to GitHub from GitLab, which GitLab already has. */
export function isCopiedFromGitLab(comment: GitHubComment): boolean {
  return /^_[^_\n]+ on GitLab, \d{4}-\d{2}-\d{2}:_/.test(comment.body);
}

/** The GitLab note for a GitHub comment, with a hidden marker to find it again. */
export function gitlabNote(comment: GitHubComment, context: MirrorContext): string {
  const who = TEAM[comment.user.login]?.name ?? comment.user.login;
  const body = convertText(comment.body, context).trim();
  return `_${who} on GitHub, ${comment.created_at.slice(0, 10)}:_\n\n${body}\n\n<!-- github-comment: ${comment.id} -->`;
}

/** The GitHub comment id a GitLab note mirrors, if it mirrors one. */
export function mirroredCommentId(note: string): number | undefined {
  const marker = NOTE_MARKER.exec(note);
  return marker ? Number(marker[1]) : undefined;
}
