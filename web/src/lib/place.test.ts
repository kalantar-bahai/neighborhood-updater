import { describe, it, expect } from 'vitest';
import { clusterNameParts, figureTyped, hiddenMembersQuestion, nucleiLabel, placeIdentity, placePatch, placeTotal, showsTotals, srpCardTitle, srpReadLine, type PlaceData } from './place';

const locality: PlaceData = {
  id: 'l1', type: 'LOCALITY', name: 'Sampleton', cluster: { id: 'c1', name: 'NC-1 Example' }, grouping: null,
  population: 61960, populationNote: null, households: null, householdsNote: null, roles: { abm: ['Cy Example'], 'abm-assistant': ['Lou Example', 'Max Example'] },
  nucleusIds: [], localities: [], srp: null,
};
const cluster: PlaceData = { ...locality, id: 'c1', type: 'CLUSTER', name: 'NC-1 Example', grouping: 'North Carolina', roles: { cso: ['Dee Example'] } };
const shown = (p: PlaceData) => Object.fromEntries(placeIdentity(p).map(f => [f.label, f.value]));

describe('placeIdentity', () => {
  it('is the locality and role holders; its cluster is in the page header (#532)', () => {
    expect(shown(locality)).toEqual({
      Locality: 'Sampleton', Organization: '', 'Contact Email': '', 'Contact Phone': '', ABM: 'Cy Example', 'ABM Assistant': 'Lou Example, Max Example',
    });
  });
  it('gives a cluster its code, grouping and cluster roles', () => {
    expect(shown(cluster)).toEqual({
      Cluster: 'Example', 'Cluster Code': 'NC-1', Grouping: 'North Carolina', ABM: '', 'ABM Assistant': '', CSO: 'Dee Example', CIC: '', ATC: '',
    });
  });
});

describe('what SRP says of where a locality is (#526, #528)', () => {
  it('follows its name, marked as SRP’s', () => {
    const fields = placeIdentity({ ...locality, srpIdentity: [{ label: 'County', value: 'Example County' }, { label: 'Electoral Unit', value: 'NC 12' }] });
    expect(fields.slice(0, 4).map(f => f.label)).toEqual(['Locality', 'County', 'Electoral Unit', 'Organization']);
    expect(fields.slice(1, 3).every(f => f.fromSrp)).toBe(true);
    expect(fields.some(f => f.label === 'Cluster')).toBe(false);
    expect(fields[1]).toEqual({ label: 'County', value: 'Example County', fromSrp: true });
  });
});

describe('a locality’s organization and contact (#519)', () => {
  it('are in its Identity, and not in a cluster’s', () => {
    expect(shown({ ...locality, organization: 'REGISTERED_GROUP', contactPhone: '555-0142' })).toMatchObject({ Organization: 'Registered group', 'Contact Phone': '555-0142' });
    expect(placeIdentity(cluster).some(f => f.edit)).toBe(false);
  });
  it('are sent as one change each, trimmed, blank meaning cleared; anything else is refused', () => {
    expect(placePatch({ id: 'l1', organization: 'NONE' })?.patch).toEqual({ organization: 'NONE' });
    expect(placePatch({ id: 'l1', organization: null })?.patch).toEqual({ organization: null });
    expect(placePatch({ id: 'l1', contactEmail: ' lsa@example.org ' })?.patch).toEqual({ contactEmail: 'lsa@example.org' });
    expect(placePatch({ id: 'l1', contactPhone: ' ' })?.patch).toEqual({ contactPhone: null });
    for (const bad of [{ organization: 'CLUB' }, { organization: '' }, { contactEmail: 5 }, { contactPhone: {} }]) expect(placePatch({ id: 'l1', ...bad })).toBeNull();
  });
  it('asks first when the Assembly’s card would be hidden with members in it', () => {
    expect([hiddenMembersQuestion('ASSEMBLY', 3), hiddenMembersQuestion('NONE', 0)]).toEqual([null, null]);
    expect(hiddenMembersQuestion('NONE', 1)).toBe("The Assembly's 1 member stays recorded and keeps their access while its card is hidden. Continue?");
    expect(hiddenMembersQuestion(null, 9)).toContain('9 members stay recorded and keep their access');
  });
});

describe('a place’s two totals', () => {
  it('each with its own note', () => {
    const note = { text: 'From SRP', title: 'From SRP' };
    expect(placeTotal({ ...cluster, populationNote: note }, 'population')).toEqual({ value: '61,960', note });
    expect(placeTotal({ ...cluster, populationNote: note }, 'households').note).toBeNull();
  });
  it('a recorded 0 is 0; not recorded is blank', () => {
    expect([placeTotal({ ...locality, households: 0 }, 'households').value, placeTotal(locality, 'households').value]).toEqual(['0', '']);
  });
  it('only with Everyone and All', () => {
    expect(showsTotals({ side: 'EVERYONE', registered: 'ALL' })).toBe(true);
    expect(showsTotals({ side: 'EVERYONE', registered: 'REGISTERED' })).toBe(false);
    expect(showsTotals({ side: 'NOT_IN_NUCLEUS', registered: 'ALL' })).toBe(false);
  });
});

it('splits a cluster’s name; a one-word name is both', () => {
  expect(clusterNameParts('NC-1 Two Words')).toEqual({ code: 'NC-1', name: 'Two Words' });
  expect(clusterNameParts('Solo')).toEqual({ code: 'Solo', name: 'Solo' });
});
it('titles the SRP card by what it holds now', () => {
  expect([srpCardTitle(locality), srpCardTitle(cluster)]).toEqual(['Feast, Fund and Holy Days', 'Milestones and coordinators']);
});
it('says when SRP was read', () => { expect(srpReadLine('2026-12-19T12:00:00Z')).toBe('From SRP, Dec 19, 2026'); });
it('counts nuclei', () => { expect([nucleiLabel(1), nucleiLabel(0)]).toEqual(['1 nucleus', '0 nuclei']); });

it('a figure as typed: a whole number with or without commas, blank for none, anything else refused', () => {
  expect(['1,250', ' 40 ', '', '  ', '0'].map(figureTyped)).toEqual([1250, 40, null, null, 0]);
  expect(['-1', '1.5', 'many'].map(figureTyped)).toEqual([undefined, undefined, undefined]);
});
