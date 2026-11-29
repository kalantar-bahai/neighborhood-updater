import { describe, it, expect } from 'vitest';
import {
  activityFragment, fieldFragment, nucleusSaveBody, parentNucleusFragment, renameFragment, typeFragment,
  typeWithMembersFragment, workersReadUrl, workersWriteBody,
} from './savePayloads';

describe('autosave fragments', () => {
  it('a flat field sends only that key', () => {
    expect(fieldFragment('totalPop', '12')).toEqual({ totalPop: '12' });
    expect(fieldFragment('narrative', '')).toEqual({ narrative: '' });
  });

  it('identity fields are nested and sent alone', () => {
    expect(renameFragment('Alpha Two')).toEqual({ identity: { name: 'Alpha Two' } });
    expect(parentNucleusFragment('Alpha')).toEqual({ identity: { parentNucleus: 'Alpha' } });
    expect(parentNucleusFragment('')).toEqual({ identity: { parentNucleus: '' } });
    expect(typeFragment('Pocket')).toEqual({ identity: { nucleusType: 'Pocket' } });
    expect(typeWithMembersFragment('MOVE_IN')).toEqual({ identity: { nucleusType: 'Neighborhood', membersOnTypeChange: 'MOVE_IN' } });
    expect(typeWithMembersFragment('END')).toEqual({ identity: { nucleusType: 'Neighborhood', membersOnTypeChange: 'END' } });
  });

  it('an activity edit sends one cell, not its siblings', () => {
    expect(activityFragment('ccs', 'part', '7')).toEqual({ activities: { ccs: { part: '7' } } });
    expect(Object.keys(activityFragment('devotionals', 'act', '3').activities as object)).toEqual(['devotionals']);
  });

  it('keeps null and empty values (cleared, not omitted)', () => {
    expect(JSON.parse(nucleusSaveBody('Alpha', activityFragment('scs', 'fof', null)))).toEqual({
      name: 'Alpha', formData: { activities: { scs: { fof: null } } },
    });
  });

  it('the request body is name then formData, byte for byte', () => {
    expect(nucleusSaveBody('Alpha', fieldFragment('totalHH', '4'))).toBe('{"name":"Alpha","formData":{"totalHH":"4"}}');
  });
});

describe('role list requests', () => {
  it('reads the full list including hidden holders, with the names encoded', () => {
    expect(workersReadUrl('Alpha & Beta', 'abm-assistant'))
      .toBe('/api/workers?nucleus=Alpha%20%26%20Beta&type=abm-assistant&includeHidden=1');
  });

  it('writes the full list with includesHidden when asked', () => {
    expect(workersWriteBody('Alpha', 'contact', ['p1'], true))
      .toBe('{"nucleus":"Alpha","type":"contact","personIds":["p1"],"includesHidden":true}');
  });

  it('omits includesHidden entirely when not asked', () => {
    expect(workersWriteBody('Alpha', 'promoter', ['p1', 'p2'], false))
      .toBe('{"nucleus":"Alpha","type":"promoter","personIds":["p1","p2"]}');
  });

  it('an empty list is still sent (clears the role)', () => {
    expect(JSON.parse(workersWriteBody('Alpha', 'promoter', [], false)).personIds).toEqual([]);
  });
});
