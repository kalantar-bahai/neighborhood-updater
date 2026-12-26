import { describe, expect, test } from 'vitest';
import type { SrpUnreadablePerson } from '@/lib/clusterNotebook';
import { unreadableLines, unreadableRow } from './srpUnreadable';

// #613 (owner's tutor Q44 A): the Admin page's "SRP records that couldn't be read", one row per person.
const now = new Date('2026-12-26T12:00:00Z');
const rec = (section: string, over: object = {}) => ({ section, list: null, reason: 'unknown value', label: null, ...over });
const person = (records: SrpUnreadablePerson['records'], checkedAt: string | null = '2026-12-26T11:50:00Z'): SrpUnreadablePerson =>
  ({ individualId: 'p1', name: 'Ana Sample', checkedAt, records });

describe('unreadableRow', () => {
  test('the count, when checked and the kinds, each kind once', () => {
    expect(unreadableRow(person([rec('Activities'), rec('Books and Courses'), rec('Activities')]), now))
      .toEqual({ count: '3 records', when: 'checked 10 min ago', kinds: 'Activities, Books and Courses' });
  });
  test('one record; no time known', () => {
    expect(unreadableRow(person([rec('Activities')], null), now)).toEqual({ count: '1 record', when: null, kinds: 'Activities' });
  });
  test('each record as a line: "<section>: <label> — <reason>", the list too when there is one', () => {
    expect(unreadableLines(person([rec('Activities', { label: 'Grade 3' }), rec('Books and Courses', { list: 'Completed' })])))
      .toEqual(['Activities: Grade 3 — unknown value', 'Books and Courses (Completed) — unknown value']);
  });
});
