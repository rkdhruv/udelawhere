import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchLeaderboard } from './leaderboard';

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
