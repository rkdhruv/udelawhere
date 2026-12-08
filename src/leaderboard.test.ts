import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { boardNote, boardRounds, boardStep, fetchLeaderboard, LOADING, medal } from './leaderboard';

const reply = (body: unknown) =>
  vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(body), { status: 200 }));

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://abcd.supabase.co');
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('fetchLeaderboard', () => {
  it('asks leaderboard() for a round count and reads its rows', async () => {
    const fetcher = reply([
      {
        rank: 1,
        display_name: 'Ana',
        total: 20000,
        finished_at: '2026-11-02T15:00:00+00:00',
        is_you: false,
      },
      {
        rank: 2,
        display_name: 'Ben',
        total: 18000,
        finished_at: '2026-11-01T14:00:00+00:00',
        is_you: true,
      },
    ]);
    vi.stubGlobal('fetch', fetcher);
    expect(await fetchLeaderboard(5)).toEqual([
      {
        rank: 1,
        displayName: 'Ana',
        total: 20000,
        finishedAt: '2026-11-02T15:00:00+00:00',
        isYou: false,
      },
      {
        rank: 2,
        displayName: 'Ben',
        total: 18000,
        finishedAt: '2026-11-01T14:00:00+00:00',
        isYou: true,
      },
    ]);
    expect(fetcher.mock.calls[0][0]).toBe('https://abcd.supabase.co/rest/v1/rpc/leaderboard');
    expect(JSON.parse(fetcher.mock.calls[0][1]!.body as string)).toEqual({
      round_count: 5,
      max_rows: 20,
    });
  });

  it('gives an empty board as no entries', async () => {
    vi.stubGlobal('fetch', reply([]));
    expect(await fetchLeaderboard(10)).toEqual([]);
  });

  it('rejects replies that are not leaderboard rows', async () => {
    vi.stubGlobal('fetch', reply([{ rank: 1, display_name: 'Ana' }]));
    await expect(fetchLeaderboard(3)).rejects.toThrow();
  });
});

describe('boardRounds', () => {
  it('opens the board the link asks for', () => {
    expect(boardRounds('?rounds=10', 5)).toBe(10);
    expect(boardRounds('rounds=3', 5)).toBe(3);
  });

  it('falls back to the remembered rounds, then 5, when the link names no board', () => {
    expect(boardRounds('', 3)).toBe(3);
    expect(boardRounds('?rounds=7', 10)).toBe(10);
    expect(boardRounds('?rounds=abc', 4)).toBe(5);
    expect(boardRounds('?rounds=', 0)).toBe(5);
  });
});

describe('boardStep', () => {
  const entries = [
    { rank: 1, displayName: 'Ana', total: 20000, finishedAt: '2026-11-02T15:00:00Z', isYou: false },
  ];

  it('shows a board once it loads', () => {
    expect(boardStep(LOADING, { type: 'loaded', entries })).toEqual({ status: 'ready', entries });
  });

  it('fails with nothing to show when the first fetch fails', () => {
    expect(boardStep(LOADING, { type: 'failed' })).toEqual({
      status: 'failed',
      entries: undefined,
    });
  });

  it('keeps the last board on screen when a refresh fails', () => {
    const ready = boardStep(LOADING, { type: 'loaded', entries });
    const failed = boardStep(ready, { type: 'failed' });
    expect(failed).toEqual({ status: 'failed', entries });
    expect(boardStep(failed, { type: 'failed' })).toEqual({ status: 'failed', entries });
  });

  it('loads again from scratch on "Try again", and recovers on the next refresh', () => {
    const failed = boardStep(LOADING, { type: 'failed' });
    expect(boardStep(failed, { type: 'retry' })).toEqual(LOADING);
    expect(boardStep(failed, { type: 'loaded', entries: [] })).toEqual({
      status: 'ready',
      entries: [],
    });
  });
});

describe('medal', () => {
  it('gives the top three a medal and no one else', () => {
    expect([1, 2, 3, 4, 10].map(medal)).toEqual(['gold', 'silver', 'bronze', undefined, undefined]);
  });
});

describe('boardNote', () => {
  it('says nothing when a signed-in Mixed game counts', () => {
    expect(boardNote(5, 'mixed', true)).toBeUndefined();
  });

  it('tells guests to sign in first', () => {
    expect(boardNote(5, 'mixed', false)).toMatch(/sign in/i);
  });

  it('says only Mixed games count, signed in or not', () => {
    expect(boardNote(5, 'easy', true)).toMatch(/only mixed/i);
    expect(boardNote(10, 'hard', false)).toMatch(/only mixed/i);
  });

  it('says nothing about games with no board, such as one cut short', () => {
    expect(boardNote(4, 'mixed', false)).toBeUndefined();
  });
});
