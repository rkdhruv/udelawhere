import { describe, expect, it } from 'vitest';
import {
  avatarInitial,
  avatarUrl,
  cleanDisplayName,
  defaultDisplayName,
  DISPLAY_NAME_MAX,
  displayNameProblem,
  FALLBACK_DISPLAY_NAME,
  loadProfile,
  parseProfile,
  sameSettings,
  type ProfileRow,
  type ProfileStore,
} from './profile';
import { DEFAULT_SETTINGS } from './settings';

/** The profiles table in memory, with the same keep-the-first rule on create as the real one. */
function memoryStore(rows: Record<string, ProfileRow> = {}) {
  const calls: string[] = [];
  const store: ProfileStore = {
    async get(userId) {
      calls.push(`get ${userId}`);
      return rows[userId] ?? null;
    },
    async create(userId, row) {
      calls.push(`create ${userId}`);
      rows[userId] ??= row;
    },
    async update(userId, row) {
      calls.push(`update ${userId}`);
      rows[userId] = { ...rows[userId], ...row };
    },
  };
  return { store, rows, calls };
}

describe('cleanDisplayName', () => {
  it('trims the ends and turns runs of whitespace into one space', () => {
    expect(cleanDisplayName('  Blue   Hen\t\nFan ')).toBe('Blue Hen Fan');
  });

  it('leaves a tidy name as it is', () => {
    expect(cleanDisplayName('YoUDee')).toBe('YoUDee');
  });
});

describe('displayNameProblem', () => {
  it('accepts names from 1 to the maximum length', () => {
    expect(displayNameProblem('A')).toBeNull();
    expect(displayNameProblem('x'.repeat(DISPLAY_NAME_MAX))).toBeNull();
  });

  it('rejects an empty name', () => {
    expect(displayNameProblem('')).toBe('Enter a name.');
  });

  it('rejects a name over the maximum length', () => {
    expect(displayNameProblem('x'.repeat(DISPLAY_NAME_MAX + 1))).toMatch(/24 characters/);
  });

  it('counts an emoji as one character, as Postgres does', () => {
    expect(displayNameProblem('🐔'.repeat(DISPLAY_NAME_MAX))).toBeNull();
    expect(displayNameProblem('🐔'.repeat(DISPLAY_NAME_MAX + 1))).not.toBeNull();
  });
});

describe('defaultDisplayName', () => {
  it("uses the first name Google gives, so the full name isn't public", () => {
    expect(defaultDisplayName({ given_name: 'Felix', full_name: 'Felix Benz' })).toBe('Felix');
  });

  it('falls back to the first word of the full name', () => {
    expect(defaultDisplayName({ full_name: '  Ada   Lovelace ' })).toBe('Ada');
    expect(defaultDisplayName({ name: 'Grace Hopper' })).toBe('Grace');
  });

  it('cuts a long name to the maximum length', () => {
    const name = defaultDisplayName({ given_name: 'Bartholomew-Maximilian-Fitzgerald' });
    expect(name).toBe('Bartholomew-Maximilian-F');
    expect(displayNameProblem(name)).toBeNull();
  });

  it('uses the fallback when there is no usable name', () => {
    for (const metadata of [undefined, {}, { given_name: '   ' }, { given_name: 42 }]) {
      expect(defaultDisplayName(metadata)).toBe(FALLBACK_DISPLAY_NAME);
    }
  });
});

describe('avatarUrl', () => {
  const PHOTO = 'https://lh3.googleusercontent.com/a/ACg8ocJ=s96-c';

  it('reads the photo Supabase copies from Google', () => {
    expect(avatarUrl({ avatar_url: PHOTO, picture: 'https://example.com/other' })).toBe(PHOTO);
    expect(avatarUrl({ picture: PHOTO })).toBe(PHOTO);
  });

  it('skips a value that is not an https URL', () => {
    expect(avatarUrl({ avatar_url: 'http://example.com/a.png', picture: PHOTO })).toBe(PHOTO);
    expect(avatarUrl({ avatar_url: 'not a url' })).toBeUndefined();
    expect(avatarUrl({ avatar_url: 'javascript:alert(1)' })).toBeUndefined();
  });

  it('is undefined when there is no photo', () => {
    for (const metadata of [undefined, {}, { avatar_url: '' }, { picture: 42 }]) {
      expect(avatarUrl(metadata)).toBeUndefined();
    }
  });
});

describe('avatarInitial', () => {
  it("capitalizes the name's first character", () => {
    expect(avatarInitial('felix')).toBe('F');
    expect(avatarInitial('  Ana')).toBe('A');
  });

  it('keeps an emoji whole', () => {
    expect(avatarInitial('🐔 Hen')).toBe('🐔');
  });

  it('is empty for an empty name', () => {
    expect(avatarInitial('')).toBe('');
  });
});

describe('parseProfile', () => {
  it('reads the name and settings', () => {
    expect(
      parseProfile({ display_name: 'Felix', settings: { rounds: 10, difficulty: 'hard' } }),
    ).toEqual({
      displayName: 'Felix',
      settings: { rounds: 10, difficulty: 'hard' },
    });
  });

  it('falls back to the default for settings this build does not understand', () => {
    expect(
      parseProfile({ display_name: 'Felix', settings: { rounds: 7, difficulty: 'mixed' } })
        .settings,
    ).toEqual(DEFAULT_SETTINGS);
    expect(parseProfile({ display_name: 'Felix', settings: null }).settings).toEqual(
      DEFAULT_SETTINGS,
    );
  });
});

describe('loadProfile', () => {
  const newProfile = {
    displayName: 'Felix',
    settings: { rounds: 3, difficulty: 'mixed' as const },
  };

  it("creates the profile on first sign-in with this device's settings", async () => {
    const { store, rows } = memoryStore();
    expect(await loadProfile(store, 'u1', newProfile)).toEqual(newProfile);
    expect(rows.u1).toEqual({
      display_name: 'Felix',
      settings: { rounds: 3, difficulty: 'mixed' },
    });
  });

  it("keeps the profile's own settings on a later sign-in, from any device", async () => {
    const { store, rows, calls } = memoryStore({
      u1: { display_name: 'Blue Hen', settings: { rounds: 10 } },
    });
    expect(await loadProfile(store, 'u1', newProfile)).toEqual({
      displayName: 'Blue Hen',
      settings: { rounds: 10, difficulty: 'mixed' },
    });
    expect(rows.u1.settings).toEqual({ rounds: 10 });
    expect(calls).toEqual(['get u1']);
  });

  it('uses the profile another tab created first', async () => {
    const { store, rows } = memoryStore();
    const get = store.get;
    // Another tab creates the profile between this tab's first read and its create.
    store.get = async (userId) => {
      const row = await get(userId);
      store.get = get;
      rows[userId] = { display_name: 'Other tab', settings: { rounds: 5 } };
      return row;
    };
    expect(await loadProfile(store, 'u1', newProfile)).toEqual({
      displayName: 'Other tab',
      settings: { rounds: 5, difficulty: 'mixed' },
    });
  });

  it('fails when the new profile cannot be read back', async () => {
    const { store } = memoryStore();
    store.create = async () => {};
    await expect(loadProfile(store, 'u1', newProfile)).rejects.toThrow(/read back/);
  });

  it('passes on an error from the store', async () => {
    const { store } = memoryStore();
    store.get = async () => {
      throw new Error('offline');
    };
    await expect(loadProfile(store, 'u1', newProfile)).rejects.toThrow('offline');
  });
});

describe('sameSettings', () => {
  it('compares by value', () => {
    const easy5 = { rounds: 5, difficulty: 'easy' } as const;
    expect(sameSettings(easy5, { ...easy5 })).toBe(true);
    expect(sameSettings(easy5, { ...easy5, rounds: 10 })).toBe(false);
    expect(sameSettings(easy5, { ...easy5, difficulty: 'hard' })).toBe(false);
  });
});
