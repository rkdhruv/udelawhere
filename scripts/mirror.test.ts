import { describe, expect, it } from 'vitest';
import {
  convertText,
  gitlabDescription,
  gitlabNote,
  isCopiedFromGitLab,
  issueChanges,
  matchIssues,
  mirroredCommentId,
  type GitHubComment,
  type GitHubIssue,
  type GitLabIssue,
  type MirrorContext,
} from './mirror.ts';

const REPO = 'https://github.com/rkdhruv/udelawhere';

function githubIssue(overrides: Partial<GitHubIssue> = {}): GitHubIssue {
  return {
    number: 56,
    title: 'Compass in the panorama viewer',
    body: 'Needs #55.',
    state: 'open',
    labels: [{ name: 'Sprint 4' }, { name: 'enhancement' }],
    assignees: [{ login: 'marcosdiazvazquez' }],
    milestone: { title: 'Sprint 4 - Week 1' },
    html_url: `${REPO}/issues/56`,
    ...overrides,
  };
}

function gitlabIssue(overrides: Partial<GitLabIssue> = {}): GitLabIssue {
  return {
    iid: 55,
    title: 'Compass in the panorama viewer',
    description: '',
    state: 'opened',
    labels: ['Sprint 4', 'enhancement'],
    assignees: [{ id: 1080 }],
    milestone: { id: 75 },
    ...overrides,
  };
}

function context(overrides: Partial<MirrorContext> = {}): MirrorContext {
  return {
    repoUrl: REPO,
    issues: new Map([
      [55, 54],
      [56, 55],
    ]),
    pullRequests: new Set([16]),
    ...overrides,
  };
}

const MILESTONES = new Map([['Sprint 4 - Week 1', 75]]);

describe('matchIssues', () => {
  it('pairs by the "Mirrored from" line, then the "Copied from" line, then the old numbers', () => {
    const github = [
      githubIssue({ number: 3, body: 'Home screen' }),
      githubIssue({ number: 16, pull_request: {} }),
      githubIssue({ number: 17, body: 'Shoot\n\n---\n_Copied from [GitLab #16](https://x)._' }),
      githubIssue({ number: 61, body: 'New on GitHub' }),
      githubIssue({ number: 62, body: 'Not on GitLab yet' }),
    ];
    const gitlab = [
      gitlabIssue({ iid: 3 }),
      gitlabIssue({ iid: 16 }),
      gitlabIssue({ iid: 60, description: 'x\n---\n_Mirrored from [GitHub #61](https://y)._' }),
    ];
    expect(matchIssues(github, gitlab)).toEqual(
      new Map([
        [61, 60],
        [17, 16],
        [3, 3],
      ]),
    );
  });

  it('never pairs two GitHub issues with one GitLab issue', () => {
    const github = [
      githubIssue({ number: 5, body: '' }),
      githubIssue({ number: 20, body: '_Copied from [GitLab #5](https://x)._' }),
    ];
    expect(matchIssues(github, [gitlabIssue({ iid: 5 })])).toEqual(new Map([[20, 5]]));
  });
});

describe('convertText', () => {
  it('uses GitLab numbers for issues that are on GitLab', () => {
    expect(convertText('Blocked by #55 and #56.', context())).toBe('Blocked by #54 and #55.');
  });

  it('links pull requests and issues not on GitLab yet to GitHub', () => {
    expect(convertText('See #16 and #99', context())).toBe(
      `See [GitHub PR #16](${REPO}/pull/16) and [GitHub #99](${REPO}/issues/99)`,
    );
  });

  it('turns GitLab links from the copy back into GitLab references', () => {
    const text =
      'In [GitLab !27](https://gitlab.eecis.udel.edu/x/-/merge_requests/27), see [GitLab #40](https://z)';
    expect(convertText(text, context())).toBe('In !27, see #40');
  });

  it('turns @mentions into names, so nobody is notified', () => {
    expect(convertText('@marcosdiazvazquez and @someone', context())).toBe('Marcos and someone');
  });

  it('leaves code, colors, emails and URL fragments alone', () => {
    const text = 'Run `npm i @types/node` for #55\n```\n#56\n```\n#8e44ad a@b.edu https://x/y#12';
    expect(convertText(text, context())).toBe(
      'Run `npm i @types/node` for #54\n```\n#56\n```\n#8e44ad a@b.edu https://x/y#12',
    );
  });
});

describe('gitlabDescription', () => {
  it('replaces the "Copied from GitLab" line with a link back to GitHub', () => {
    const issue = githubIssue({
      body: 'Needs #55.\n\n---\n_Copied from [GitLab #55](https://x)._',
    });
    expect(gitlabDescription(issue, context())).toBe(
      'Needs #54.\n\n---\n' +
        `_Mirrored from [GitHub #56](${REPO}/issues/56). ` +
        'Edit it on GitHub; changes made here are overwritten._',
    );
  });

  it('works without a body', () => {
    expect(gitlabDescription(githubIssue({ body: null }), context())).toMatch(/^_Mirrored from/);
  });
});

describe('issueChanges', () => {
  it('sends every field for a new issue', () => {
    expect(issueChanges(githubIssue(), undefined, context(), MILESTONES)).toEqual({
      title: 'Compass in the panorama viewer',
      description: gitlabDescription(githubIssue(), context()),
      labels: 'Sprint 4,enhancement',
      assignee_ids: [1080],
      milestone_id: 75,
    });
  });

  it('sends nothing when GitLab is up to date', () => {
    const current = gitlabIssue({
      description: gitlabDescription(githubIssue(), context()),
      labels: ['enhancement', 'Sprint 4'],
    });
    expect(issueChanges(githubIssue(), current, context(), MILESTONES)).toEqual({});
  });

  it('sends only what changed', () => {
    const issue = githubIssue({
      state: 'closed',
      labels: [{ name: 'Sprint 4' }, { name: 'In review' }],
      assignees: [{ login: 'marcosdiazvazquez' }, { login: 'stranger' }],
      milestone: null,
    });
    const current = gitlabIssue({ description: gitlabDescription(issue, context()) });
    expect(issueChanges(issue, current, context(), MILESTONES)).toEqual({
      labels: 'In review,Sprint 4',
      milestone_id: 0,
      state_event: 'close',
    });
  });

  it('reopens an issue reopened on GitHub', () => {
    const current = gitlabIssue({
      state: 'closed',
      description: gitlabDescription(githubIssue(), context()),
    });
    expect(issueChanges(githubIssue(), current, context(), MILESTONES)).toEqual({
      state_event: 'reopen',
    });
  });
});

describe('comments', () => {
  const comment: GitHubComment = {
    id: 123,
    body: 'Done in #16, thanks @rkdhruv',
    created_at: '2026-10-30T12:00:00Z',
    user: { login: 'Justarp' },
  };

  it('names the author and marks the note with the comment id', () => {
    const note = gitlabNote(comment, context());
    expect(note).toBe(
      `_Justin on GitHub, 2026-10-30:_\n\nDone in [GitHub PR #16](${REPO}/pull/16), thanks Dhruv\n\n` +
        '<!-- github-comment: 123 -->',
    );
    expect(mirroredCommentId(note)).toBe(123);
    expect(mirroredCommentId('A note written on GitLab')).toBeUndefined();
  });

  it('recognizes comments copied from GitLab', () => {
    expect(isCopiedFromGitLab({ ...comment, body: '_Nathan on GitLab, 2026-10-27:_\n\nHi' })).toBe(
      true,
    );
    expect(isCopiedFromGitLab(comment)).toBe(false);
  });
});
