import { describe, expect, test } from 'vitest';
import { toWorkers } from './workers';
import type { Individual } from './clusterNotebook';

// One mapping for role holders, used by the nucleus page and /api/workers (#379). inSrp is for the SRP dot.
describe('toWorkers', () => {
  test('name, email and whether SRP has them', () => {
    const ind = { id: 'i1', firstName: 'Ada', familyName: 'Example', middleNames: null, nickname: null, sex: null, phone: null,
      email: 'ada@example.org', ageCategory: null, inSrp: true } as Individual;
    expect(toWorkers([ind, { ...ind, id: 'i2', inSrp: false }])).toEqual([
      { id: 'i1', name: 'Ada Example', email: 'ada@example.org', inSrp: true },
      { id: 'i2', name: 'Ada Example', email: 'ada@example.org', inSrp: false },
    ]);
  });
});
