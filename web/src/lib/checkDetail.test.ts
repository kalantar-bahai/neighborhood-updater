import { describe, expect, test } from 'vitest';
import type { PersonSrpActivities } from '@kalantar-bahai/activity-ui';
import { checkErrorDetail } from './checkDetail';

// #611: cluster-notebook's errorDetail on a failed person check (their #675; Administrators and CSOs only).
const s = (over: Partial<PersonSrpActivities> & { errorDetail?: string }): PersonSrpActivities =>
  ({ status: 'FAILED', requestedAt: '', startedAt: null, checkedAt: null, error: 'READ_FAILED', entries: [], books: [], ...over });
describe('checkErrorDetail', () => {
  test('a failed check with a detail: the detail', () => {
    expect(checkErrorDetail({ s: s({ errorDetail: 'rosters · activity-rosters · startDate' }), error: null, gaveUp: false })).toBe('rosters · activity-rosters · startDate');
  });
  test('none sent (not an Administrator or CSO), not failed, or no answer: nothing', () => {
    expect(checkErrorDetail({ s: s({}), error: null, gaveUp: false })).toBeNull();
    expect(checkErrorDetail({ s: s({ errorDetail: '  ' }), error: null, gaveUp: false })).toBeNull();
    expect(checkErrorDetail({ s: s({ status: 'DONE', errorDetail: 'x' }), error: null, gaveUp: false })).toBeNull();
    expect(checkErrorDetail({ s: null, error: "Couldn't check.", gaveUp: false })).toBeNull();
  });
});
