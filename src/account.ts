import { useSyncExternalStore } from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import type { GameHistoryStore } from './history';
import {
  avatarUrl,
  cleanDisplayName,
  defaultDisplayName,
  displayNameProblem,
  loadProfile,
  sameSettings,
  type Profile,
  type ProfileStore,
} from './profile';
import { loadSettings, saveSettings, type GameSettings } from './settings';
import { siteUrl } from './share';

/**
 * Optional sign-in with Google through Supabase Auth (#57). Like the game in useGame.ts, the account
 * lives outside React so every screen reads the same one.
 *
 * The Supabase project comes in at build time. A build without it, such as a fork or a CI check,
 * has no sign-in at all and plays exactly as before.
 */
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

/** Where supabase-js keeps the session in localStorage; its helper keys start with this too. */
export const AUTH_STORAGE_KEY = 'udelawhere-auth';

export type Account =
  /** This build has no Supabase project, so there's nothing to sign in to. */
  | { status: 'unavailable' }
  /** Checking a saved sign-in, or finishing one Google just sent the player back from. */
  | { status: 'loading' }
  | { status: 'guest'; problem?: string }
  /**
   * `profile` is missing until it loads, and stays missing if that fails (see `problem`).
   * `avatarUrl` is the player's Google photo, shown only to them.
   */
  | {
      status: 'signed-in';
      userId: string;
      email?: string;
      avatarUrl?: string;
      profile?: Profile;
      problem?: string;
    };

type SignedIn = Extract<Account, { status: 'signed-in' }>;

/** Query and hash parameters Supabase adds when it sends the player back from Google. */
const AUTH_PARAMS = ['code', 'sb_flow_id', 'error', 'error_code', 'error_description'];

/**
 * The URL without the parameters of a failed sign-in, or null if it has none. supabase-js removes
 * them after a sign-in that works, but leaves them after one that doesn't.
 */
export function withoutAuthParams(href: string): string | null {
  const url = new URL(href);
  const hash = new URLSearchParams(url.hash.slice(1));
  const inSearch = AUTH_PARAMS.some((param) => url.searchParams.has(param));
  const inHash = AUTH_PARAMS.some((param) => hash.has(param));
  if (!inSearch && !inHash) return null;
  if (inSearch) AUTH_PARAMS.forEach((param) => url.searchParams.delete(param));
  if (inHash) {
    AUTH_PARAMS.forEach((param) => hash.delete(param));
    url.hash = hash.toString();
  }
  return url.href;
}

/**
 * Whether there's a sign-in for supabase-js to pick up: a saved session, or a player Google just
 * sent back (supabase-js kept a code verifier, and the URL has the code or an error). Otherwise the
 * player is a guest, which is known at once, without downloading supabase-js. A verifier left over
 * from a sign-in that was abandoned doesn't count, or it would load supabase-js on every visit.
 */
export function hasSignInToPickUp(
  keys: readonly string[],
  href: string,
  storageKey = AUTH_STORAGE_KEY,
): boolean {
  if (keys.includes(storageKey)) return true;
  const signingIn = keys.some((key) => key.startsWith(`${storageKey}-`));
  return signingIn && withoutAuthParams(href) !== null;
}

/** What to tell the player after a sign-in that didn't work. Nothing if they chose to cancel. */
export function signInProblem(error: unknown): string | undefined {
  const details = (error as { details?: { error?: unknown } } | null)?.details;
  if (details?.error === 'access_denied') return undefined;
  return "Couldn't sign in with Google. Try again.";
}

/** Whether there's a sign-in here to pick up. False where there's no page, such as in tests. */
function signInHere(): boolean {
  // Storage can also be unavailable (private browsing, blocked cookies); then it's a guest.
  try {
    return hasSignInToPickUp(Object.keys(localStorage), window.location.href);
  } catch {
    return false;
  }
}

function initialAccount(): Account {
  if (!SUPABASE_URL || !SUPABASE_KEY) return { status: 'unavailable' };
  return signInHere() ? { status: 'loading' } : { status: 'guest' };
}

let account: Account = initialAccount();
const listeners = new Set<() => void>();

function set(next: Account) {
  account = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The player's account right now, for code outside React. */
export function currentAccount(): Account {
  return account;
}

/** Calls `listener` whenever the account changes. Returns a function that stops it. */
export const onAccountChange = subscribe;

/** The account if the same player is still signed in, so a late reply can't land on someone else. */
function signedInAs(userId: string): SignedIn | null {
  return account.status === 'signed-in' && account.userId === userId ? account : null;
}

interface Connection {
  supabase: SupabaseClient;
  profiles: ProfileStore;
  games: GameHistoryStore;
}

let connection: Promise<Connection> | undefined;

/** Loads supabase-js the first time it's needed and picks up any saved or returning sign-in. */
function connect(): Promise<Connection> {
  connection ??= (async () => {
    const { createSupabase, gameHistoryStore, profileStore } = await import('./supabase');
    const supabase = createSupabase(SUPABASE_URL!, SUPABASE_KEY!, AUTH_STORAGE_KEY);
    const connected = {
      supabase,
      profiles: profileStore(supabase),
      games: gameHistoryStore(supabase),
    };

    // Finishes the sign-in if Google just sent the player back, then reads the session.
    const { error } = await supabase.auth.initialize();
    const { data } = await supabase.auth.getSession();
    if (error) {
      const cleaned = withoutAuthParams(window.location.href);
      if (cleaned) window.history.replaceState(window.history.state, '', cleaned);
    }
    show(connected, data.session, error ? signInProblem(error) : undefined);

    supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION') return; // Already shown above.
      // supabase-js asks that its listeners not call back into it until it has finished.
      setTimeout(() => show(connected, session), 0);
    });
    return connected;
  })();
  // Let a later click try again if supabase-js didn't load, such as when offline.
  connection.catch(() => (connection = undefined));
  return connection;
}

function show(connected: Connection, session: Session | null, problem?: string) {
  if (!session) {
    // Already a guest, such as after signOut: keep what it told the player.
    if (account.status === 'guest' && !problem) return;
    set({ status: 'guest', problem });
    return;
  }
  const { id: userId, email, user_metadata } = session.user;
  // The same player again: a refreshed token, or the same sign-in seen from another tab.
  if (signedInAs(userId)) return;

  set({ status: 'signed-in', userId, email, avatarUrl: avatarUrl(user_metadata) });
  loadProfile(connected.profiles, userId, {
    displayName: defaultDisplayName(user_metadata),
    settings: loadSettings(),
  }).then(
    (profile) => {
      const current = signedInAs(userId);
      if (!current) return;
      // The profile's settings become this device's, so the next game here plays with them.
      saveSettings(profile.settings);
      set({ ...current, profile });
    },
    () => {
      const current = signedInAs(userId);
      if (current)
        set({ ...current, problem: "Couldn't load your profile. Refresh to try again." });
    },
  );
}

// A player who signed in before, or is coming back from Google, is picked up at once.
if (account.status === 'loading') {
  connect().catch(() =>
    set({ status: 'guest', problem: "Couldn't check your sign-in. Refresh to try again." }),
  );
}

/** The player's account. Re-renders when they sign in or out, or their profile changes. */
export function useAccount(): Account {
  return useSyncExternalStore(subscribe, () => account);
}

/**
 * Sends the player to Google to sign in; they come back to Home. Resolves to false if that
 * couldn't start, with the reason in the account's `problem`.
 */
export async function signIn(): Promise<boolean> {
  try {
    const { supabase } = await connect();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      // Let players with more than one Google account, such as UD and personal, pick one.
      options: { redirectTo: siteUrl(), queryParams: { prompt: 'select_account' } },
    });
    if (error) throw error;
    return true;
  } catch {
    set({ status: 'guest', problem: "Couldn't reach Google. Try again." });
    return false;
  }
}

/**
 * The signed-in player's access token for calls to Supabase, or null for a guest. Never loads
 * supabase-js for a guest.
 */
export async function accessToken(): Promise<string | null> {
  if (account.status !== 'signed-in' && account.status !== 'loading') return null;
  try {
    const { supabase } = await connect();
    // Refreshes the token first if it has expired.
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

/** Where the signed-in player's games are saved (#67). Loads supabase-js if it isn't yet. */
export async function accountGames(): Promise<GameHistoryStore> {
  return (await connect()).games;
}

/**
 * Deletes the signed-in player's Supabase Auth user, and with it everything stored about them
 * (supabase/migrations/20261203000001_delete_account.sql). Throws if that failed, in which case
 * nothing was deleted. Doesn't sign out: see deleteAccount in deleteAccount.ts.
 */
export async function deleteSupabaseUser(): Promise<void> {
  if (account.status !== 'signed-in') throw new Error('Nobody is signed in.');
  const { supabase } = await connect();
  const { error } = await supabase.rpc('delete_account');
  if (error) throw error;
}

/**
 * Signs out on this device only. The settings stay here, as a guest's would. `message` is shown
 * at the top of Home afterwards, such as to say the account was deleted.
 */
export async function signOut(message?: string) {
  try {
    const { supabase } = await connect();
    // Removes the session here before telling Supabase, so it works offline too.
    await supabase.auth.signOut({ scope: 'local' });
  } catch {
    // Only telling Supabase failed; this device is signed out either way.
  }
  set({ status: 'guest', problem: message });
}

/** Remembers settings on this device and, for a signed-in player, in their profile. */
export function rememberSettings(settings: GameSettings) {
  saveSettings(settings);
  if (account.status !== 'signed-in' || !account.profile) return;
  if (sameSettings(account.profile.settings, settings)) return;

  const { userId } = account;
  set({ ...account, profile: { ...account.profile, settings } });
  connect()
    .then(({ profiles }) => profiles.update(userId, { settings }))
    .catch(() => {
      // The choice still applies on this device; the profile catches up the next time it changes.
    });
}

/** Saves a new display name. Resolves to what's wrong with it, or null once it's saved. */
export async function saveDisplayName(input: string): Promise<string | null> {
  const name = cleanDisplayName(input);
  const problem = displayNameProblem(name);
  if (problem) return problem;
  if (account.status !== 'signed-in' || !account.profile) return 'Sign in to save a name.';

  const { userId } = account;
  try {
    const { profiles } = await connect();
    await profiles.update(userId, { display_name: name });
  } catch {
    return "Couldn't save your name. Try again.";
  }
  const current = signedInAs(userId);
  if (current?.profile) set({ ...current, profile: { ...current.profile, displayName: name } });
  return null;
}
