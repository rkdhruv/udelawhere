// Turns the playtest files in data/playtests/ into each location's expectedScore and plays in
// data/locations.json, and lists the hardest and easiest photos (#59).
// Usage: npm run playtests

import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseGuesses, type PlaytestGuess } from '../src/playtest.ts';
import type { Location } from './locations.ts';
import { MIN_PLAYERS, MIN_PLAYS, expectedScores, uniqueGuesses } from './playtests.ts';

const root = path.join(import.meta.dirname, '..');
const playtestsDir = path.join(root, 'data', 'playtests');
const locationsFile = path.join(root, 'data', 'locations.json');

const files = await readdir(playtestsDir).then(
  (names) => names.filter((name) => name.endsWith('.json')).sort(),
  () => [],
);

const guesses: PlaytestGuess[] = [];
for (const file of files) {
  let found: PlaytestGuess[];
  try {
    found = parseGuesses(JSON.parse(await readFile(path.join(playtestsDir, file), 'utf8')));
  } catch {
    console.warn(`warning: data/playtests/${file} isn't valid JSON; skipped`);
    continue;
  }
  if (found.length === 0) console.warn(`warning: data/playtests/${file} has no guesses`);
  guesses.push(...found);
}

const locations = JSON.parse(await readFile(locationsFile, 'utf8')) as Location[];
const { scores, unknown } = expectedScores(
  locations.map((location) => location.id),
  guesses,
);
for (const location of locations) {
  const { expectedScore, plays } = scores.get(location.id)!;
  location.expectedScore = expectedScore;
  location.plays = plays;
}
await writeFile(locationsFile, `${JSON.stringify(locations, null, 2)}\n`);

for (const id of unknown) {
  console.warn(`warning: guesses at "${id}", which isn't in data/locations.json; skipped`);
}
const short = locations.filter(({ id }) => {
  const { plays, players } = scores.get(id)!;
  return plays < MIN_PLAYS || players < MIN_PLAYERS;
});
if (short.length > 0) {
  console.warn(
    `warning: ${short.length} location(s) need more plays (at least ${MIN_PLAYS}, by ${MIN_PLAYERS} testers):`,
  );
  for (const { id } of short) {
    const { plays, players } = scores.get(id)!;
    console.warn(`  ${id}: ${plays} play(s) by ${players} tester(s)`);
  }
}

const played = locations
  .filter((location) => location.expectedScore !== null)
  .sort((a, b) => a.expectedScore! - b.expectedScore!);
const row = ({ id, expectedScore, plays }: Location) =>
  `  ${String(expectedScore).padStart(4)}  ${id} (${plays} play${plays === 1 ? '' : 's'})`;
if (played.length > 0) {
  console.log('Hardest:');
  played.slice(0, 5).forEach((location) => console.log(row(location)));
  console.log('Easiest:');
  played
    .slice(-5)
    .reverse()
    .forEach((location) => console.log(row(location)));
}
console.log(
  `Read ${uniqueGuesses(guesses).length} guess(es) from ${files.length} file(s); ` +
    `${played.length} of ${locations.length} location(s) have an expected score`,
);
