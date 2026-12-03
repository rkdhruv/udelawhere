import data from '../data/locations.json';
import tileData from '../data/tiles.json';
import { difficultyPool, type MeasuredSpot } from './difficulty';
import type { GameServer } from './gameServer';
import type { RoundPhoto } from './gameState';
import type { CampusLocation } from './locations';
import type { TileLevel } from './photoPaths';
import { scoreGuess } from './scoring';

/**
 * The game server for builds without Supabase: the answers ship in the bundle and are scored in
 * the browser. Only gameServer.ts imports this, and only in such builds.
 */

/** Every spot a round can be played at, with what the playtests measured of it. */
export const LOCATIONS: readonly (CampusLocation & MeasuredSpot)[] = data;

/** Tile levels by location id, written by `npm run photos:web` for photos wider than 4096. */
const TILE_LEVELS: Record<string, TileLevel[] | undefined> = tileData;

/** Which locations each game plays, kept for a refresh mid-game. Each tab plays its own games. */
const STORAGE_KEY = 'udelawhere-local-games';

/**
 * `count` different locations picked at random, or every one if there are fewer. The first steps
 * of a Fisher-Yates shuffle: each pick is uniform over the locations left.
 */
export function pickLocations(
  from: readonly CampusLocation[],
  count: number,
  random = Math.random,
): CampusLocation[] {
  const pool = [...from];
  const picked = Math.min(count, pool.length);
  for (let i = 0; i < picked; i++) {
    const j = i + Math.floor(random() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, picked);
}

/** What the player sees of a location before guessing. */
export function roundPhoto(location: CampusLocation): RoundPhoto {
  return {
    image: location.image,
    heading: location.heading,
    tiles: TILE_LEVELS[location.id] ?? null,
  };
}

function loadGames(): Record<string, string[]> {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, string[]>;
  } catch {
    return {};
  }
}

function saveGame(id: string, locationIds: string[]) {
  try {
    // Only the latest game is ever played, so earlier ones can go.
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ [id]: locationIds }));
  } catch {
    // The game still plays; it just can't be scored after a refresh.
  }
}

const games = new Map<string, CampusLocation[]>();

function gameLocations(id: string): CampusLocation[] | undefined {
  if (!games.has(id)) {
    const ids = loadGames()[id];
    const locations = ids?.map((locationId) => LOCATIONS.find((l) => l.id === locationId));
    if (locations?.every(Boolean)) games.set(id, locations as CampusLocation[]);
  }
  return games.get(id);
}

export const localGames: GameServer = {
  async start(rounds, difficulty) {
    const locations = pickLocations(difficultyPool(LOCATIONS, difficulty), rounds);
    if (locations.length === 0) throw new Error('There are no locations to play.');
    const id = crypto.randomUUID();
    games.set(id, locations);
    saveGame(
      id,
      locations.map((location) => location.id),
    );
    return { id, photos: locations.map(roundPhoto) };
  },

  async guess(gameId, round, guess) {
    const location = gameLocations(gameId)?.[round - 1];
    if (!location) throw new Error('That game or round is gone.');
    const actual = { lat: location.lat, lng: location.lng };
    return {
      locationId: location.id,
      locationName: location.name,
      guess,
      actual,
      ...scoreGuess(guess, actual),
    };
  },
};
