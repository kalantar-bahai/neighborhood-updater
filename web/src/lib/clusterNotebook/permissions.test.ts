import { describe, test, expect, vi, beforeEach } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(async () => ({ getToken: vi.fn(async () => 'test-token') })),
}));

import { getAssignableRoleDetails, getMyPermissions } from './permissions';
import { mockFetch, jsonResponse } from './testHelpers';

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', mockFetch);
});

describe('getMyPermissions', () => {
  test('returns the PermissionSet for a known entity', async () => {
    const permissions = { canRead: true, canWrite: true, canChangeIdentity: true, canDelete: false, canAssignRoles: true, assignableRoles: ['ATC-Collaborator'], createableEntityTypes: ['individual', 'nucleus', 'setting'] };
    mockFetch.mockResolvedValue(jsonResponse({ data: { myPermissions: permissions } }));

    const result = await getMyPermissions('XX-001 Cluster A');

    expect(result).toEqual(permissions);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ entityName: 'XX-001 Cluster A' });
    expect(body.query).toContain('myPermissions');
  });

  test('returns null for an entity name cluster-notebook does not recognize', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { myPermissions: null } }));

    const result = await getMyPermissions('Nonexistent');

    expect(result).toBeNull();
  });
});

describe('getAssignableRoleDetails', () => {
  test('returns the list of role/permissions pairs', async () => {
    const roles = [
      { role: 'ATC-Collaborator', permissions: { canRead: true, canWrite: true, canChangeIdentity: true, canDelete: false, canAssignRoles: true, assignableRoles: [], createableEntityTypes: [] } },
      { role: 'accompanier', permissions: { canRead: true, canWrite: true, canChangeIdentity: false, canDelete: false, canAssignRoles: true, assignableRoles: [], createableEntityTypes: [] } },
    ];
    mockFetch.mockResolvedValue(jsonResponse({ data: { assignableRoleDetails: roles } }));

    const result = await getAssignableRoleDetails('XX-001 Cluster A');

    expect(result).toEqual(roles);
  });

  test('returns an empty array when cluster-notebook returns null', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { assignableRoleDetails: null } }));

    const result = await getAssignableRoleDetails('Nonexistent');

    expect(result).toEqual([]);
  });
});
