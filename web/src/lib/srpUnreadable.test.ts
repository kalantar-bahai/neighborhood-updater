import { describe, expect, test } from 'vitest';
import type { SrpUnreadablePerson, SrpUnreadableRecord } from '@/lib/clusterNotebook';
import { unreadableLines, unreadableRow } from './srpUnreadable';

// #613 (owner's tutor Q44 A): the Admin page's "SRP records that couldn't be read", one row per person.
const now = new Date('2026-12-26T12:00:00Z');
const rec = (section: SrpUnreadableRecord['section'], over: Partial<SrpUnreadableRecord> = {}): SrpUnreadableRecord =>
  ({ section, listName: null, reason: 'unknown value', studyItem: null, ...over });
const summary = { id: 'p1', firstName: 'Ana', familyName: 'Sample', middleNames: null, nickname: null, place: null, placeSync: null, inSrp: true };
const person = (records: SrpUnreadableRecord[], checkedAt: string | null = '2026-12-26T11:50:00Z'): SrpUnreadablePerson => ({ person: summary, checkedAt, records });

describe('unreadableRow', () => {
  test('the count, when checked and the kinds, each kind once, in words', () => {
    expect(unreadableRow(person([rec('ACTIVITY_HISTORY'), rec('BOOKS_AND_COURSES'), rec('ACTIVITY_HISTORY')]), now))
      .toEqual({ count: '3 records', when: 'checked 10 min ago', kinds: 'Activity history, Books and Courses' });
  });
  test('one record; no time known', () => {
    expect(unreadableRow(person([rec('ACTIVITY_HISTORY')], null), now)).toEqual({ count: '1 record', when: null, kinds: 'Activity history' });
  });
  test('each record as a line: "<section> (<list>): <study item> — <reason>"', () => {
    expect(unreadableLines(person([rec('ACTIVITY_HISTORY', { studyItem: 'Grade 3' }), rec('BOOKS_AND_COURSES', { listName: 'Completed' })])))
      .toEqual(['Activity history: Grade 3 — unknown value', 'Books and Courses (Completed) — unknown value']);
  });
});
