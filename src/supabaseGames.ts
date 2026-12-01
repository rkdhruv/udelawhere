import { accessToken } from './account';
import type { GameServer } from './gameServer';
import { isRoundPhoto, isRoundRecord } from './gameState';

/**
 * The game server for builds with a Supabase project: start_game and submit_guess in
 * supabase/migrations/20261117000000_games.sql. Called with plain fetch rather than supabase-js,
 * so guests still never download it; a signed-in player's token makes the game theirs.
 */

/** Calls a database function through Supabase's REST API and returns its result. */
export async function callFunction(
  name: string,
  args: Record<string, unknown>,
  token: string | null,
  fetcher: typeof fetch = fetch,
): Promise<unknown> {
  const url = import.meta.env.VITE_SUPABASE_URL!.replace(/\/$/, '');
  const response = await fetcher(`${url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY!,
      'Content-Type': 'application/json',
      // Without a player's token, the publishable key alone makes the call a guest's.
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(args),
  });
  if (!response.ok) throw new Error(`${name} failed with ${response.status}`);
  return response.json();
}

export const supabaseGames: GameServer = {
  async start(rounds) {
    const game = (await callFunction(
      'start_game',
      { round_count: rounds },
      await accessToken(),
    )) as {
      id?: unknown;
      photos?: unknown;
    };
    if (
      typeof game?.id !== 'string' ||
      !Array.isArray(game.photos) ||
      game.photos.length === 0 ||
      !game.photos.every(isRoundPhoto)
    ) {
      throw new Error('start_game gave an unexpected reply');
    }
    return { id: game.id, photos: game.photos };
  },

  async guess(gameId, round, guess) {
    const result = await callFunction(
      'submit_guess',
      { game_id: gameId, round_number: round, guess_lat: guess.lat, guess_lng: guess.lng },
      await accessToken(),
    );
    if (!isRoundRecord(result)) throw new Error('submit_guess gave an unexpected reply');
    return result;
  },
};
