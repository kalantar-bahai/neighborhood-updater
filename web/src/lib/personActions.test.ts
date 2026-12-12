import { describe, expect, test } from 'vitest';
import type { PersonDetails } from './clusterNotebook';
import { mergeKeepPerson, mergeWithUrl, personMenu } from './personActions';

// Q191 (owner: "yes", 2026-12-12): one row of person actions in the shared PersonView. PR A: Open <nucleus> and
// Merge with…; Move, Hide, Archive and Delete come when cluster-notebook says who may.
describe('personMenu', () => {
  test('Open <their nucleus> where the screen can open one, then Merge with… for those who may merge', () => {
    expect(personMenu({ nucleus: 'Birchfield', canOpenNucleus: true, canMerge: true }))
      .toEqual([{ key: 'open', label: 'Open Birchfield' }, { key: 'merge', label: 'Merge with…' }]);
  });
  test('no Open for the nucleus whose page this already is', () => {
    expect(personMenu({ nucleus: 'Birchfield', canOpenNucleus: true, canMerge: false, here: 'Birchfield' })).toEqual([]);
    expect(personMenu({ nucleus: 'Birchfield', canOpenNucleus: true, canMerge: false, here: 'Maple Court' })).toEqual([{ key: 'open', label: 'Open Birchfield' }]);
  });
  test('no Open without a nucleus, or where nothing can be opened (the Admin page)', () => {
    expect(personMenu({ nucleus: null, canOpenNucleus: true, canMerge: true })).toEqual([{ key: 'merge', label: 'Merge with…' }]);
    expect(personMenu({ nucleus: 'Birchfield', canOpenNucleus: false, canMerge: false })).toEqual([]);
  });
});

describe('Merge with…', () => {
  test('opens the merge page with this person as the one to keep', () => {
    expect(mergeWithUrl('p 1')).toBe('/admin/merge?keep=p%201');
  });
  test('the person kept, from their details, as the merge page shows a picked person', () => {
    const d = {
      individual: { id: 'p1', firstName: 'Mira', familyName: 'Testwood', middleNames: null, nickname: null, inSrp: true, ageCategory: 'ADULT',
        placeSync: null, place: { id: 's1', name: 'Birchfield', type: 'SETTING', locality: 'Testville', cluster: 'Test Cluster', localityId: 'l1', homeNucleus: 'Birchfield' } },
      address: '14 Example Lane',
    } as unknown as PersonDetails;
    expect(mergeKeepPerson(d)).toEqual({
      cluster: 'Test Cluster',
      person: { individual: d.individual, ageCategory: 'ADULT', placePath: ['Test Cluster', 'Testville', 'Birchfield'], hasAccess: false, pendingInvitation: null, address: '14 Example Lane' },
    });
  });
  test('no cluster known: nothing to fill in', () => {
    expect(mergeKeepPerson({ individual: { id: 'p1', place: null } } as unknown as PersonDetails)).toBeNull();
  });
});
