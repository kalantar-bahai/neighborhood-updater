import { describe, expect, it } from 'vitest';
import { manageAccessRoles } from './manageAccessRoles';

describe('manageAccessRoles', () => {
  it('leaves out roles managed elsewhere: accompanier, contact, abm-assistant and LSA', () => {
    expect(manageAccessRoles(['accompanier', 'contact', 'ATC', 'CIC', 'LSA', 'abm-assistant'])).toEqual(['ATC', 'CIC']);
  });

  it('keeps the order of the rest', () => {
    expect(manageAccessRoles(['CIC-Collaborator', 'ATC'])).toEqual(['CIC-Collaborator', 'ATC']);
  });
});
