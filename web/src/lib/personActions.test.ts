import { describe, expect, test } from 'vitest';
import type { PersonDetails } from './clusterNotebook';
import { addMenu, hideLines, menuPlacement, mergeKeepPerson, mergePairUrl, mergeWithUrl, personMenu } from './personActions';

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
  test('or with both people of a pair', () => {
    expect(mergePairUrl('p 1', 'p&2')).toBe('/admin/merge?keep=p%201&remove=p%262');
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
  // Someone added by hand is at the cluster itself, whose place has no cluster of its own (#498).
  test('someone at the cluster itself: that cluster', () => {
    const place = { id: 'c1', name: 'Test Cluster', type: 'CLUSTER', locality: null, cluster: null, localityId: null, homeNucleus: null };
    const got = mergeKeepPerson({ individual: { id: 'p1', place } } as unknown as PersonDetails);
    expect([got?.cluster, got?.person.placePath]).toEqual(['Test Cluster', ['Test Cluster']]);
  });
  test('no cluster known: nothing to fill in', () => {
    expect(mergeKeepPerson({ individual: { id: 'p1', place: null } } as unknown as PersonDetails)).toBeNull();
  });
});

// Coordinator 2026-12-12: low on the screen the menu ran off the bottom; part B gives it up to seven rows.
describe('menuPlacement', () => {
  const button = (top: number) => ({ top, bottom: top + 44 });
  test('below the button when its rows fit there', () => {
    expect(menuPlacement(button(100), 844, 2)).toEqual({ top: 148 });
  });
  test('above the button when they don\'t fit below but do above', () => {
    expect(menuPlacement(button(700), 844, 7)).toEqual({ bottom: 148 });
  });
  test('neither: from the top of the screen, scrolling within it', () => {
    expect(menuPlacement(button(200), 360, 7)).toEqual({ top: 8, maxHeight: 344 });
  });
});

// Part B (Q191): Hide, Unhide, Archive and Delete, each only when cluster-notebook says the user may (#431).
describe('personMenu, part B', () => {
  const base = { nucleus: 'Birchfield', canOpenNucleus: true, canMerge: true };
  test('in order: Open, Hide/Unhide for each nucleus, then Merge, Archive, Delete', () => {
    expect(personMenu({ ...base, hideAt: ['Birchfield', 'Cedar Hollow'], unhideAt: ['Maple Court'], archive: 'archive', canDelete: true }).map(i => i.label))
      .toEqual(['Open Birchfield', 'Hide from Birchfield…', 'Hide from Cedar Hollow…', 'Unhide from Maple Court', 'Merge with…', 'Archive…', 'Delete…']);
  });
  test('Unarchive… for someone archived; nothing they may not do', () => {
    expect(personMenu({ ...base, canMerge: false, archive: 'unarchive' }).map(i => i.label)).toEqual(['Open Birchfield', 'Unarchive…']);
    expect(personMenu({ ...base, canMerge: false, hideAt: [], unhideAt: [], archive: null, canDelete: false }).map(i => i.label)).toEqual(['Open Birchfield']);
  });
  test('each item names what it acts on', () => {
    expect(personMenu({ ...base, canMerge: false, hideAt: ['Cedar Hollow'], unhideAt: ['Maple Court'] }).slice(1))
      .toEqual([{ key: 'hide', label: 'Hide from Cedar Hollow…', nucleus: 'Cedar Hollow' }, { key: 'unhide', label: 'Unhide from Maple Court', nucleus: 'Maple Court' }]);
  });
});

// Part B2 (Q191): Move, and "Add to a nucleus…" for someone with none (canMove, cluster-notebook #431).
describe('personMenu, Move', () => {
  test('Move to another nucleus… right after Open, when the server says they may be moved', () => {
    expect(personMenu({ nucleus: 'Birchfield', canOpenNucleus: true, canMerge: false, canMove: true, hideAt: ['Birchfield'] }).map(i => i.label))
      .toEqual(['Open Birchfield', 'Move to another nucleus…', 'Hide from Birchfield…']);
  });
  test('not in the menu without a nucleus: "Add to a nucleus…" is a button of its own', () => {
    expect(personMenu({ nucleus: null, canOpenNucleus: true, canMerge: false, canMove: true })).toEqual([]);
  });
});

// cluster-notebook #435: every screen reads hides and roles from PersonDetails, so the popup and Roles say what the
// card says.
describe('hides and roles from PersonDetails', () => {
  const d = {
    hides: [
      { nucleus: { id: 'n1', name: 'Maple Court' }, hiddenAt: '2026-11-23T10:00:00Z', hiddenBy: null, reason: 'moved away' },
      { nucleus: { id: 'n2', name: 'Cedar Walk' }, hiddenAt: '2026-11-24T10:00:00Z', hiddenBy: null, reason: null },
    ],
    rolesAt: [{ nucleus: { id: 'n1', name: 'Maple Court' }, roles: ['accompanier', 'promoter'], changeable: ['promoter'] }],
  } as unknown as PersonDetails;
  test('hideLines: this page\'s hide first and without its name; the others name their nucleus', () => {
    expect(hideLines(d, 'Cedar Walk')).toEqual(['Hidden on 2026-11-24', 'Hidden from Maple Court on 2026-11-23: moved away']);
    expect(hideLines(d, null)).toEqual(['Hidden from Maple Court on 2026-11-23: moved away', 'Hidden from Cedar Walk on 2026-11-24']);
    expect(hideLines({} as PersonDetails, null)).toEqual([]);
  });
});

// Home's "+ Add" (coordinator 2026-12-12): Person… first, Neighborhood… second, fixed; only one: straight to it.
describe('addMenu', () => {
  test('both, Person first', () => {
    expect(addMenu(true, true)).toEqual([{ key: 'person', label: 'Person…' }, { key: 'nucleus', label: 'Neighborhood…' }]);
  });
  test('one or none', () => {
    expect(addMenu(true, false)).toEqual([{ key: 'person', label: 'Person…' }]);
    expect(addMenu(false, true)).toEqual([{ key: 'nucleus', label: 'Neighborhood…' }]);
    expect(addMenu(false, false)).toEqual([]);
  });
});
