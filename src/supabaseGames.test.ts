import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { supabaseGames } from './supabaseGames';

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
    const starter = reply({ id: 'game-1', photos: [photo] });
    vi.stubGlobal('fetch', starter);
    expect(await supabaseGames.start(5, 'hard')).toEqual({ id: 'game-1', photos: [photo] });
    expect(JSON.parse(starter.mock.calls[0][1]!.body as string)).toEqual({
      round_count: 5,
      difficulty: 'hard',
    });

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
    await expect(supabaseGames.start(5, 'mixed')).rejects.toThrow();
    vi.stubGlobal('fetch', reply({ ...round, points: null }));
    await expect(supabaseGames.guess('game-1', 1, { lat: 0, lng: 0 })).rejects.toThrow();
  });
});
