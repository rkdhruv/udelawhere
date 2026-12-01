import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { callFunction, supabaseGames } from './supabaseGames';

const reply = (body: unknown, status = 200) =>
  vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(body), { status }));

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://abcd.supabase.co/');
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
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

describe('supabaseGames', () => {
  const photo = { image: 'photos/1f86e5b3627f5b11.jpg', heading: 162.8, tiles: null };
  const round = {
    locationId: 'laurel-hall',
    locationName: 'Laurel Hall',
    actual: { lat: 39.6802, lng: -75.7529 },
    guess: { lat: 39.68, lng: -75.75 },
    distanceMeters: 250.1,
    points: 1007,
  };

  it('starts a game and scores a guess through start_game and submit_guess', async () => {
    vi.stubGlobal('fetch', reply({ id: 'game-1', photos: [photo] }));
    expect(await supabaseGames.start(5)).toEqual({ id: 'game-1', photos: [photo] });

    const fetcher = reply(round);
    vi.stubGlobal('fetch', fetcher);
    expect(await supabaseGames.guess('game-1', 1, { lat: 39.68, lng: -75.75 })).toEqual(round);
    expect(JSON.parse(fetcher.mock.calls[0][1]!.body as string)).toEqual({
      game_id: 'game-1',
      round_number: 1,
      guess_lat: 39.68,
      guess_lng: -75.75,
    });
  });

  it('rejects replies that are not what the functions return', async () => {
    vi.stubGlobal('fetch', reply({ id: 'game-1', photos: [] }));
    await expect(supabaseGames.start(5)).rejects.toThrow();
    vi.stubGlobal('fetch', reply({ ...round, points: null }));
    await expect(supabaseGames.guess('game-1', 1, { lat: 0, lng: 0 })).rejects.toThrow();
  });
});
