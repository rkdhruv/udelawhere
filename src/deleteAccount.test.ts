import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Account } from './account';
import {
  ACCOUNT_DELETED,
  CLOSED,
  DELETE_FAILED,
  deleteAccount,
  deleteStep,
  type DeleteAction,
  type DeleteStep,
} from './deleteAccount';

const mock = vi.hoisted(() => ({
  account: { status: 'guest' } as Account,
  calls: [] as string[],
  supabaseFails: false,
}));

vi.mock('./account', () => ({
  currentAccount: () => mock.account,
  deleteSupabaseUser: async () => {
    mock.calls.push('delete user');
    if (mock.supabaseFails) throw new Error('offline');
  },
  signOut: async (message?: string) => {
    mock.calls.push(`sign out: ${message}`);
  },
}));

vi.mock('./playerHistory', () => ({
  forgetAccount: async (userId: string, keepHere: boolean) => {
    mock.calls.push(`forget ${userId}, ${keepHere ? 'keep' : 'clear'} here`);
  },
}));

beforeEach(() => {
  mock.account = { status: 'signed-in', userId: 'ana' };
  mock.calls = [];
  mock.supabaseFails = false;
});

describe('deleteAccount', () => {
  it('deletes the user, then forgets the account here, then signs out', async () => {
    expect(await deleteAccount(false)).toBeNull();
    expect(mock.calls).toEqual([
      'delete user',
      'forget ana, clear here',
      `sign out: ${ACCOUNT_DELETED}`,
    ]);
  });

  it("keeps the player's games in this browser when asked", async () => {
    await deleteAccount(true);
    expect(mock.calls).toContain('forget ana, keep here');
  });

  it('leaves the account and this device alone when Supabase fails', async () => {
    mock.supabaseFails = true;
    expect(await deleteAccount(false)).toBe(DELETE_FAILED);
    expect(mock.calls).toEqual(['delete user']);
  });

  it('does nothing for a guest', async () => {
    mock.account = { status: 'guest' };
    expect(await deleteAccount(false)).toMatch(/sign in/i);
    expect(mock.calls).toEqual([]);
  });
});

describe('deleteStep', () => {
  const run = (...actions: DeleteAction[]) => actions.reduce<DeleteStep>(deleteStep, CLOSED);

  it('opens to a confirmation with keeping the games here off', () => {
    expect(run({ type: 'open' })).toEqual({ step: 'confirming', keepHistory: false });
  });

  it('remembers the choice to keep the games, through deleting', () => {
    expect(run({ type: 'open' }, { type: 'keep-history', keep: true }, { type: 'delete' })).toEqual(
      { step: 'deleting', keepHistory: true },
    );
  });

  it('cancels back to closed, and opens fresh next time', () => {
    const reopened = run(
      { type: 'open' },
      { type: 'keep-history', keep: true },
      { type: 'cancel' },
      { type: 'open' },
    );
    expect(reopened).toEqual({ step: 'confirming', keepHistory: false });
  });

  it('goes back to the confirmation with the problem when deleting fails', () => {
    const failed = run(
      { type: 'open' },
      { type: 'keep-history', keep: true },
      { type: 'delete' },
      { type: 'failed', problem: DELETE_FAILED },
    );
    expect(failed).toEqual({ step: 'confirming', keepHistory: true, problem: DELETE_FAILED });
    // The problem stays while the player changes their choice, until they try again.
    expect(deleteStep(failed, { type: 'keep-history', keep: false })).toMatchObject({
      problem: DELETE_FAILED,
    });
    expect(deleteStep(failed, { type: 'delete' })).toEqual({ step: 'deleting', keepHistory: true });
  });

  it("can't be cancelled or changed while Supabase is deleting", () => {
    const deleting = run({ type: 'open' }, { type: 'delete' });
    for (const action of [
      { type: 'cancel' },
      { type: 'keep-history', keep: true },
      { type: 'delete' },
      { type: 'open' },
    ] as const) {
      expect(deleteStep(deleting, action)).toBe(deleting);
    }
  });

  it("can't delete or fail without being asked to confirm first", () => {
    expect(run({ type: 'delete' })).toBe(CLOSED);
    expect(run({ type: 'failed', problem: 'x' })).toBe(CLOSED);
    expect(run({ type: 'keep-history', keep: true })).toBe(CLOSED);
  });
});
