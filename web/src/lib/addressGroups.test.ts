import { describe, expect, it } from 'vitest';
import { canRecordLocation, groupByAddress, type AddressParts } from './addressGroups';

const parts = (over: Partial<AddressParts>): AddressParts => ({ number: null, street: null, streetKey: null, building: null, buildingKey: null, unit: null, ...over });
const row = (name: string, p: AddressParts | null) => ({ name, addressParts: p });
const book = {
  streets: [{ name: 'Elm Street', key: 'elm st' }, { name: 'Example Lane', key: 'example ln' }],
  buildings: [{ name: 'Elm Apartments', key: 'elm apartments' }],
};

describe('groupByAddress', () => {
  const rows = [
    row('Cara', parts({ number: '12', street: 'Elm St', streetKey: 'elm st' })),
    row('Ada', parts({ number: '4', street: 'Elm Street', streetKey: 'elm st', unit: 'B' })),
    row('Ben', parts({ number: '4', street: 'Elm Street', streetKey: 'elm st', unit: 'A' })),
    row('Dan', parts({ building: 'Elm Apts', buildingKey: 'elm apartments', unit: '3' })),
    row('Eve', null),
    row('Abe', null),
    row('Fay', parts({ number: '10', street: 'Example Lane', streetKey: 'example ln' })),
    row('Gus', parts({ street: 'Oak Ave', streetKey: 'oak ave' })),
  ];
  const groups = groupByAddress(rows, book);

  it('heads each street and building with the book\'s spelling, else the first one seen, by name, Other last', () => {
    expect(groups.map(g => g.title)).toEqual(['Elm Apartments', 'Elm Street', 'Example Lane', 'Oak Ave', 'Other']);
  });
  it('orders a street by number, then unit, then name', () => {
    expect(groups[1].rows.map(r => r.name)).toEqual(['Ben', 'Ada', 'Cara']);
  });
  it('puts unrecognised addresses under Other, by name', () => {
    expect(groups.at(-1)).toEqual({ key: 'other', title: 'Other', rows: [rows[5], rows[4]] });
  });
  it('orders numbers like 2, 10, 10A', () => {
    const g = groupByAddress([
      row('x', parts({ number: '10A', streetKey: 's', street: 'S' })),
      row('y', parts({ number: '10', streetKey: 's', street: 'S' })),
      row('z', parts({ number: '2', streetKey: 's', street: 'S' })),
    ], { streets: [], buildings: [] });
    expect(g[0].rows.map(r => r.name)).toEqual(['z', 'y', 'x']);
  });
  it('gives no Other group when every address is recognised', () => {
    expect(groupByAddress([rows[0]], book).map(g => g.title)).toEqual(['Elm Street']);
  });
});

describe('canRecordLocation (stage 4b)', () => {
  it('needs a building, or a street with a number', () => {
    expect(canRecordLocation(parts({ building: 'Elm Apts', buildingKey: 'elm apartments' }))).toBe(true);
    expect(canRecordLocation(parts({ number: '4', street: 'Elm St', streetKey: 'elm st' }))).toBe(true);
    expect(canRecordLocation(parts({ street: 'Elm St', streetKey: 'elm st' }))).toBe(false);
    expect(canRecordLocation(null)).toBe(false);
    expect(canRecordLocation(undefined)).toBe(false);
  });
});
