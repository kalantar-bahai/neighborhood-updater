import { describe, expect, test } from 'vitest';
import type { ActivityChange } from './clusterNotebook/activities';
import { pendingCreateLine } from './pendingCreate';

const sent = (over: Partial<ActivityChange>): ActivityChange => ({
  id: 'c1', activityId: 'a1', kind: 'ADD_PERSON', summary: '', status: 'PENDING', code: null, message: null, requestedAt: '2026-12-03T10:00:00Z',
  people: [], endDate: null, item: null, next: null, startDate: null, activityType: null, nucleusId: null, ...over,
});
const p = (individualId: string | null, name: string | null, over: object = {}) =>
  ({ individualId, name, role: 'PARTICIPANT' as const, completed: null, continues: null, addedBefore: null, ...over });

describe('pendingCreateLine', () => {
  test("a new activity's list line: what it studies, since when, how many, the teachers", () => {
    expect(pendingCreateLine(sent({
      kind: 'CREATE', activityId: null, item: { name: 'Grade 1', startDate: null }, startDate: '2026-12-04',
      people: [p('t1', 'Ada Example', { role: 'FACILITATOR' }), p('c', 'Cara Example'), p('d', 'Dev Example')],
    }))).toBe('Grade 1 · since Dec 4, 2026 · 2 participants · Ada');
  });
});
