import { currentAccount, deleteSupabaseUser, signOut } from './account';
import { forgetAccount } from './playerHistory';

/**
 * Deleting your account (#68), from the Profile screen. Supabase deletes the player's user and,
 * through `on delete cascade`, everything stored about them; then this device forgets the account
 * and signs out, and the player plays on as a guest.
 */

/** What Supabase deletes, as the confirmation lists it. Keep in step with docs/backend.md. */
export const DELETED_DATA = [
  'Your display name and saved settings',
  'Your games and personal bests saved to your account',
  'Your scores on the leaderboard',
] as const;

export const ACCOUNT_DELETED = 'Your account was deleted.';
export const DELETE_FAILED =
  "Couldn't delete your account, so nothing was removed. Check your connection and try again.";

/**
 * Deletes the signed-in player's account, then signs out. With `keepHistory`, their games stay in
 * this browser as a guest's; otherwise they're cleared from it too. Resolves to what went wrong, or
 * null once the account is gone. If Supabase fails, nothing is deleted and the player stays signed
 * in.
 */
export async function deleteAccount(keepHistory: boolean): Promise<string | null> {
  const account = currentAccount();
  if (account.status !== 'signed-in') return 'Sign in to delete your account.';
  try {
    await deleteSupabaseUser();
  } catch {
    return DELETE_FAILED;
  }
  await forgetAccount(account.userId, keepHistory);
  await signOut(ACCOUNT_DELETED);
  return null;
}

/** Where the Profile screen's "Delete account" is. */
export type DeleteStep =
  /** Just the "Delete account…" button. */
  | { step: 'closed' }
  /** Asking to confirm, with what will be removed. `problem` says why the last try failed. */
  | { step: 'confirming'; keepHistory: boolean; problem?: string }
  /** Waiting on Supabase. Nothing can be changed or cancelled. */
  | { step: 'deleting'; keepHistory: boolean };

export type DeleteAction =
  | { type: 'open' }
  | { type: 'cancel' }
  | { type: 'keep-history'; keep: boolean }
  | { type: 'delete' }
  | { type: 'failed'; problem: string };

export const CLOSED: DeleteStep = { step: 'closed' };

/**
 * The next step of the confirmation. Actions that don't fit the step, such as cancelling while
 * Supabase is deleting, change nothing.
 */
export function deleteStep(state: DeleteStep, action: DeleteAction): DeleteStep {
  switch (action.type) {
    case 'open':
      // Keeping the games here is a choice the player makes; it starts off.
      return state.step === 'closed' ? { step: 'confirming', keepHistory: false } : state;
    case 'cancel':
      return state.step === 'confirming' ? CLOSED : state;
    case 'keep-history':
      return state.step === 'confirming'
        ? { step: 'confirming', keepHistory: action.keep, problem: state.problem }
        : state;
    case 'delete':
      return state.step === 'confirming'
        ? { step: 'deleting', keepHistory: state.keepHistory }
        : state;
    case 'failed':
      return state.step === 'deleting'
        ? { step: 'confirming', keepHistory: state.keepHistory, problem: action.problem }
        : state;
  }
}
