import { parseSettings, type GameSettings } from './settings';

/** Longest display name, in characters. The profiles table checks the same limit. */
export const DISPLAY_NAME_MAX = 24;

/** Name used when the sign-in provider gives none. */
export const FALLBACK_DISPLAY_NAME = 'Player';

/** A signed-in player's profile: the name shown on the leaderboard, and their settings. */
export interface Profile {
  displayName: string;
  settings: GameSettings;
}

/** A row of the `profiles` table, as Supabase returns it (the id aside). */
export interface ProfileRow {
  display_name: string;
  settings: unknown;
}

/** Where profiles are kept: Supabase in the app, an in-memory stand-in in tests. */
export interface ProfileStore {
  get(userId: string): Promise<ProfileRow | null>;
  /** Adds the row, or leaves the existing one alone if another tab created it first. */
  create(userId: string, row: ProfileRow): Promise<void>;
  update(userId: string, row: Partial<ProfileRow>): Promise<void>;
}

/** Characters, not UTF-16 units, so an emoji counts once, as it does in Postgres. */
const length = (text: string) => [...text].length;

/** A name as it will be stored: no space at either end, and runs of whitespace made one space. */
export function cleanDisplayName(input: string): string {
  return input.trim().replace(/\s+/g, ' ');
}

/** What's wrong with a cleaned display name, or null if it can be saved. */
export function displayNameProblem(name: string): string | null {
  if (name === '') return 'Enter a name.';
  if (length(name) > DISPLAY_NAME_MAX) return `Keep it to ${DISPLAY_NAME_MAX} characters.`;
  return null;
}

/**
 * The display name a new profile starts with: the player's first name from Google, so their full
 * name isn't on the leaderboard unless they choose to put it there.
 */
export function defaultDisplayName(metadata: Record<string, unknown> | undefined): string {
  const text = (key: string) => {
    const value = metadata?.[key];
    return typeof value === 'string' ? cleanDisplayName(value) : '';
  };
  const first = text('given_name') || text('full_name').split(' ')[0] || text('name').split(' ')[0];
  const name = cleanDisplayName([...first].slice(0, DISPLAY_NAME_MAX).join(''));
  return name || FALLBACK_DISPLAY_NAME;
}

/** A profile from its row, with any setting that isn't valid in this build back at its default. */
export function parseProfile(row: ProfileRow): Profile {
  return { displayName: row.display_name, settings: parseSettings(row.settings) };
}

/**
 * The signed-in player's profile. On their first sign-in it is created with this device's
 * settings; after that the profile's own settings win, so they follow the player to a new device.
 */
export async function loadProfile(
  store: ProfileStore,
  userId: string,
  newProfile: Profile,
): Promise<Profile> {
  const saved = await store.get(userId);
  if (saved) return parseProfile(saved);

  await store.create(userId, {
    display_name: newProfile.displayName,
    settings: newProfile.settings,
  });
  // Read it back rather than assume ours went in: another tab may have created it first.
  const created = await store.get(userId);
  if (!created) throw new Error('The new profile could not be read back.');
  return parseProfile(created);
}

export function sameSettings(a: GameSettings, b: GameSettings): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
