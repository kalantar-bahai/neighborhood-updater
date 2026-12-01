import { describe, expect, it } from 'vitest';
import { addressHitLine, mergeAddressHits } from './addressSearch';

const hit = (address: string, nucleus: string | null, placeName: string, peopleCount: number) =>
  ({ address, nucleus: nucleus ? { id: `id-${nucleus}`, name: nucleus } : null, placeName, peopleCount });

describe('addressHitLine', () => {
  it('the address, how many people, and its nucleus', () => {
    expect(addressHitLine(hit('12 Example Lane', 'Maple Court', 'Maple Court', 3))).toEqual({ address: '12 Example Lane · 3 people', target: 'Maple Court', nucleus: 'Maple Court' });
    expect(addressHitLine(hit('12 Example Lane', 'Maple Court', 'Maple Court', 1)).address).toBe('12 Example Lane · 1 person');
  });
  it('no nucleus: the place, marked as such', () => {
    expect(addressHitLine(hit('14 Example Lane', null, 'Chapel Hill', 2))).toEqual({ address: '14 Example Lane · 2 people', target: 'Chapel Hill (no nucleus)', nucleus: null });
  });
});

describe('mergeAddressHits', () => {
  it("joins the clusters' hits by street, then house number, then nucleus, up to the limit", () => {
    const a = [hit('5 Example Road', 'Cedar Walk', 'Cedar Walk', 1), hit('3 Example Lane', 'Birch Row', 'Birch Row', 2)];
    const b = [hit('12 Example Lane', 'Maple Court', 'Maple Court', 3), hit('12 Example Lane', null, 'Chapel Hill', 1)];
    expect(mergeAddressHits([a, b], 3).map(h => `${h.address}/${h.nucleus?.name ?? '-'}`))
      .toEqual(['3 Example Lane/Birch Row', '12 Example Lane/-', '12 Example Lane/Maple Court']);
  });
});
