// Prints SQL that loads data/locations.json and data/tiles.json into Supabase's locations table,
// where the game reads the answers from (#31). Run it after the locations change, then paste the
// output into the Supabase SQL editor.
// Usage: npm run --silent db:locations | pbcopy

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { TileLevel } from '../src/photoPaths.ts';
import type { Location } from './locations.ts';
import { locationsSql } from './supabase-seed.ts';

const root = path.join(import.meta.dirname, '..');
const read = async (file: string) =>
  JSON.parse(await readFile(path.join(root, 'data', file), 'utf8')) as unknown;

const locations = (await read('locations.json')) as Location[];
const tiles = (await read('tiles.json')) as Record<string, TileLevel[]>;
process.stdout.write(locationsSql(locations, tiles));
