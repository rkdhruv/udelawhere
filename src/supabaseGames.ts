import { accessToken } from './account';
import type { GameServer } from './gameServer';
import { isRoundPhoto, isRoundRecord } from './gameState';
import { callFunction } from './supabaseFunctions';

/**
 * The game server for builds with a Supabase project: start_game and submit_guess in
 * supabase/migrations/20261117000000_games.sql. A signed-in player's token makes the game theirs.
 */

export const supabaseGames: GameServer = {
  async start(rounds, difficulty) {
    const game = (await callFunction(
      'start_game',
      { round_count: rounds, difficulty },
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
