import { describe, expect, it } from 'vitest';
import type { Location } from './locations.ts';
import { locationsSql } from './supabase-seed.ts';

function location(overrides: Partial<Location> = {}): Location {
  return {
    id: 'laurel-hall',
    name: 'Laurel Hall',
    lat: 39.6802,
    lng: -75.7529,
    heading: 162.8,
    image: 'photos/ee926c18c4c0c35b.jpg',
    capturedAt: null,
    capturedBy: null,
    indoor: false,
    notes: '',
    expectedScore: null,
    plays: 0,
    ...overrides,
  };
}

describe('locationsSql', () => {
  it('upserts every location with its tiles, and turns off the rest', () => {
    const sql = locationsSql(
      [
        location(),
        location({
          id: 'ud-fountain',
          name: 'UD Fountain',
          heading: null,
          image: 'photos/9e9993e49ff57bd5.jpg',
        }),
      ],
      { 'laurel-hall': [{ width: 4096, cols: 8, rows: 4 }] },
    );
    expect(sql).toContain(
      `  ('laurel-hall', 'Laurel Hall', 39.6802, -75.7529, 'photos/ee926c18c4c0c35b.jpg', 162.8, '[{"width":4096,"cols":8,"rows":4}]'::jsonb, null, true),`,
    );
    expect(sql).toContain(
      `  ('ud-fountain', 'UD Fountain', 39.6802, -75.7529, 'photos/9e9993e49ff57bd5.jpg', null, null, null, true)\n`,
    );
    expect(sql).toContain(
      `update public.locations set active = false where id not in ('laurel-hall', 'ud-fountain');`,
    );
    expect(sql.startsWith('-- Generated')).toBe(true);
    expect(sql).toMatch(/begin;[\s\S]*commit;\n$/);
  });

  it("sets each spot's difficulty from the playtests, as the app works it out", () => {
    const measured = (id: string, expectedScore: number) =>
      location({ id, expectedScore, plays: 5 });
    const sql = locationsSql(
      [measured('easy-one', 4500), measured('middle', 3000), measured('hard-one', 900), location()],
      {},
    );
    expect(sql).toMatch(/\('easy-one', .*, 'easy', true\)/);
    expect(sql).toMatch(/\('middle', .*, null, true\)/);
    expect(sql).toMatch(/\('hard-one', .*, 'hard', true\)/);
    expect(sql).toMatch(/\('laurel-hall', .*, null, true\)/);
    expect(sql).toContain('difficulty = excluded.difficulty');
  });

  it('escapes quotes in names', () => {
    expect(locationsSql([location({ name: "Smith's Lawn" })], {})).toContain(`'Smith''s Lawn'`);
  });

  it('turns every spot off when there are none', () => {
    const sql = locationsSql([], {});
    expect(sql).not.toContain('insert');
    expect(sql).toContain('update public.locations set active = false;');
  });
});
