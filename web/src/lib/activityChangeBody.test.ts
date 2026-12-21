import { describe, expect, test } from 'vitest';
import { parseActivityChange } from './activityChangeBody';

const ok = (body: unknown) => {
  const r = parseActivityChange(body);
  if (!r.ok) throw new Error(r.error);
  return r.value;
};
const error = (body: unknown) => {
  const r = parseActivityChange(body);
  return r.ok ? null : r.error;
};

describe('parseActivityChange', () => {
  test('needs a nucleus and a known action', () => {
    expect(error(null)).toBe('Missing nucleus');
    expect(error({ nucleus: 'Maple Court' })).toBe('Unknown action');
    expect(error({ nucleus: 'Maple Court', action: 'delete' })).toBe('Unknown action');
  });

  test('or a place, never both (#538); a cluster’s create names its locality', () => {
    expect(ok({ place: 'l1', action: 'dismiss', changeId: 'c1' })).toEqual({ place: 'l1', action: 'dismiss', changeId: 'c1' });
    expect(error({ nucleus: 'Maple Court', place: 'l1', action: 'dismiss', changeId: 'c1' })).toBe('Missing nucleus');
    const create = { action: 'create', activityType: 'cc', startDate: '2026-12-04', studyItem: 'Grade 1', facilitators: [], participants: [] };
    expect(ok({ place: 'c1', locality: 'l2', ...create })).toMatchObject({ place: 'c1', locality: 'l2', action: 'create' });
    expect(ok({ place: 'l1', locality: 'l2', action: 'dismiss', changeId: 'c1' })).toEqual({ place: 'l1', action: 'dismiss', changeId: 'c1' });
  });

  test('add and remove: an activity, a person and a role', () => {
    expect(ok({ nucleus: 'Maple Court', action: 'add', activityId: 'a1', individualId: 'i1', role: 'PARTICIPANT' }))
      .toEqual({ nucleus: 'Maple Court', action: 'add', activityId: 'a1', individualId: 'i1', role: 'PARTICIPANT' });
    expect(error({ nucleus: 'M', action: 'remove', activityId: 'a1', individualId: 'i1', role: 'TEACHER' })).toBe('Invalid role');
    expect(error({ nucleus: 'M', action: 'remove', activityId: 'a1', role: 'FACILITATOR' })).toBe('Missing person');
  });

  test('complete: dates as YYYY-MM-DD, marks, added people, and next or null', () => {
    const body = {
      nucleus: 'M', action: 'complete', activityId: 'a1', endDate: '2026-12-03',
      marks: [{ individualId: 'i1', completed: false }], addedBefore: [{ individualId: 'i9', role: 'PARTICIPANT' }],
      next: { studyItem: 'Grade 2', startDate: '2026-12-04', continuing: ['i2'] },
    };
    expect(ok(body)).toEqual(body);
    expect(ok({ ...body, next: null }).action).toBe('complete');
    expect(error({ ...body, endDate: '12/3/2026' })).toBe('Invalid date');
    expect(error({ ...body, marks: [{ individualId: 'i1', completed: 'yes' }] })).toBe('Invalid marks');
    expect(error({ ...body, next: { studyItem: '', startDate: '2026-12-04', continuing: [] } })).toBe('Invalid next item');
  });

  test('suspend, create, correct, cancel and dismiss', () => {
    expect(ok({ nucleus: 'M', action: 'suspend', activityId: 'a1', endDate: '2026-12-03' }).action).toBe('suspend');
    const create = { nucleus: 'M', action: 'create', activityType: 'cc', startDate: '2026-12-04', studyItem: 'Grade 1', facilitators: ['i1'], participants: [] };
    expect(ok(create)).toEqual(create);
    expect(error({ ...create, activityType: 'dg' })).toBe('Unknown activity type');
    const correct = { nucleus: 'M', action: 'correct', activityId: 'a1', studyItem: 'Grade 1', itemStartDate: '2025-09-07', individualId: 'i1', completed: false };
    expect(ok(correct)).toEqual(correct);
    // Removing someone from a completed item is a separate mutation the app doesn't offer; null is never a mark.
    expect(error({ ...correct, completed: null })).toBe('Invalid mark');
    expect(ok({ nucleus: 'M', action: 'cancel', changeId: 'c1' })).toEqual({ nucleus: 'M', action: 'cancel', changeId: 'c1' });
    expect(error({ nucleus: 'M', action: 'dismiss' })).toBe('Missing change');
  });

  test('drops anything it was not asked for', () => {
    expect(ok({ nucleus: 'M', action: 'cancel', changeId: 'c1', extra: 'x' })).not.toHaveProperty('extra');
  });
});
