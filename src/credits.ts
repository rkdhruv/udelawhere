import data from '../data/locations.json';

/** The senior design team, as listed on the About page, by first name. */
export const TEAM: readonly string[] = [
  'Dhruv Patel',
  'Felix David Benz',
  'Justin Andrew Arpaia',
  'Marcos Diaz Vazquez',
  'Nathaniel Christopher Black',
];

/** Someone who took photos in the game, and how many spots they photographed. */
export interface PhotoCredit {
  name: string;
  photos: number;
}

/**
 * Who took the photos, from each location's `capturedBy`, most photos first. Blank and unrecorded
 * names are left out, so the list can be empty.
 */
export function photographers(locations: readonly { capturedBy: string | null }[]): PhotoCredit[] {
  const counts = new Map<string, number>();
  for (const { capturedBy } of locations) {
    const name = capturedBy?.trim();
    if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts]
    .map(([name, photos]) => ({ name, photos }))
    .sort((a, b) => b.photos - a.photos || a.name.localeCompare(b.name));
}

/** Photographers of the locations in `data/locations.json`. */
export const PHOTOGRAPHERS = photographers(data);
