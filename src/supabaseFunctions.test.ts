import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { callFunction } from './supabaseFunctions';

const reply = (body: unknown, status = 200) =>
  vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(body), { status }));

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://abcd.supabase.co/');
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('callFunction', () => {
  it("posts the arguments to the function's REST endpoint as a guest", async () => {
    const fetcher = reply({ ok: true });
    expect(await callFunction('start_game', { round_count: 5 }, null, fetcher)).toEqual({
      ok: true,
    });
    expect(fetcher).toHaveBeenCalledWith('https://abcd.supabase.co/rest/v1/rpc/start_game', {
      method: 'POST',
      headers: { apikey: 'sb_publishable_test', 'Content-Type': 'application/json' },
      body: '{"round_count":5}',
    });
  });

  it("sends a signed-in player's token", async () => {
    const fetcher = reply({});
    await callFunction('start_game', {}, 'player-token', fetcher);
    expect(fetcher.mock.calls[0][1]!.headers).toMatchObject({
      Authorization: 'Bearer player-token',
    });
  });

  it('fails on an error reply', async () => {
    await expect(
      callFunction('start_game', {}, null, reply({ message: 'no' }, 400)),
    ).rejects.toThrow('start_game failed with 400');
  });
});
