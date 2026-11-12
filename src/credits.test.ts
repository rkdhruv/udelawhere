import { describe, expect, it } from 'vitest';
import { photographers } from './credits';

describe('photographers', () => {
  it('counts photos per person, most first, then by name', () => {
    const locations = [
      { capturedBy: 'Sam' },
      { capturedBy: 'Alex' },
      { capturedBy: 'Sam' },
      { capturedBy: 'Blair' },
    ];
    expect(photographers(locations)).toEqual([
      { name: 'Sam', photos: 2 },
      { name: 'Alex', photos: 1 },
      { name: 'Blair', photos: 1 },
    ]);
  });

  it('leaves out unrecorded and blank names', () => {
    const locations = [{ capturedBy: null }, { capturedBy: '  ' }, { capturedBy: ' Sam ' }];
    expect(photographers(locations)).toEqual([{ name: 'Sam', photos: 1 }]);
  });

  it('is empty when no one is recorded', () => {
    expect(photographers([{ capturedBy: null }])).toEqual([]);
  });
});
