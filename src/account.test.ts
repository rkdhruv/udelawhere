import { describe, expect, it } from 'vitest';
import { AUTH_STORAGE_KEY, hasSignInToPickUp, signInProblem, withoutAuthParams } from './account';

describe('hasSignInToPickUp', () => {
  const HOME = 'https://pages.eecis.udel.edu/udelawhere-0f486a/';
  const VERIFIER = `${AUTH_STORAGE_KEY}-code-verifier`;

  it('finds a saved session', () => {
    expect(hasSignInToPickUp(['udelawhere-settings', AUTH_STORAGE_KEY], HOME)).toBe(true);
  });

  it('finds a player Google just sent back, with a code or an error', () => {
    expect(hasSignInToPickUp([VERIFIER], `${HOME}?code=abc`)).toBe(true);
    expect(hasSignInToPickUp([VERIFIER], `${HOME}?error=access_denied`)).toBe(true);
  });

  it('ignores a verifier left over from an abandoned sign-in', () => {
    expect(hasSignInToPickUp([VERIFIER], HOME)).toBe(false);
  });

  it("is false for a guest, whose storage holds only the game's own keys", () => {
    expect(hasSignInToPickUp([], `${HOME}?code=abc`)).toBe(false);
    expect(hasSignInToPickUp(['udelawhere-settings', 'udelawhere-game'], HOME)).toBe(false);
    expect(hasSignInToPickUp([`${AUTH_STORAGE_KEY}x`], `${HOME}?code=abc`)).toBe(false);
  });
});

describe('withoutAuthParams', () => {
  const HOME = 'https://pages.eecis.udel.edu/udelawhere-0f486a/';

  it('removes the error Supabase sends back after a failed sign-in', () => {
    expect(
      withoutAuthParams(
        `${HOME}?error=access_denied&error_code=provider_error&error_description=Cancelled`,
      ),
    ).toBe(HOME);
  });

  it('removes a code left behind by a failed exchange, and errors in the hash', () => {
    expect(withoutAuthParams(`${HOME}?code=abc&sb_flow_id=1`)).toBe(HOME);
    expect(withoutAuthParams(`${HOME}#error=server_error&error_description=Oops`)).toBe(HOME);
  });

  it('keeps every other parameter', () => {
    expect(withoutAuthParams(`${HOME}?error=access_denied&debug=1#view=2`)).toBe(
      `${HOME}?debug=1#view=2`,
    );
  });

  it('is null when there is nothing to remove', () => {
    expect(withoutAuthParams(HOME)).toBeNull();
    expect(withoutAuthParams(`${HOME}?debug=1#top`)).toBeNull();
  });
});

describe('signInProblem', () => {
  it('says nothing when the player cancelled on Google', () => {
    expect(signInProblem({ details: { error: 'access_denied', code: 'x' } })).toBeUndefined();
  });

  it('asks the player to try again after any other failure', () => {
    for (const error of [{ details: { error: 'server_error' } }, new Error('network'), null]) {
      expect(signInProblem(error)).toMatch(/try again/i);
    }
  });
});
