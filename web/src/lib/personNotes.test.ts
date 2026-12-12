import { describe, expect, test } from 'vitest';
import { noteHeading } from './personNotes';

// Q194 (owner: yes, 2026-12-12): "▸ NOTES (14)"; each note "12 Dec · Ada Example", then its text.
describe('noteHeading', () => {
  const by = { firstName: 'Ada', middleNames: null, familyName: 'Example', nickname: null, place: null, placeSync: null, inSrp: false } as never;
  test('day and month this year, with the author', () => {
    expect(noteHeading({ createdAt: '2026-12-12T15:00:00Z', author: by }, '2026-12-13')).toBe('12 Dec · Ada Example');
  });
  test('the year when not this one; no author: the date alone', () => {
    expect(noteHeading({ createdAt: '2025-03-04T15:00:00Z', author: null }, '2026-12-13')).toBe('4 Mar 2025');
  });
});
