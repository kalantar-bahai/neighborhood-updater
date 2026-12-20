import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('./access', () => ({ getNucleusPermissions: vi.fn() }));

import { getNucleusPermissions, type PermissionSet } from './access';
import { ClusterNotebookCodedError, ClusterNotebookForbiddenError } from './clusterNotebook';
import { requireSignedIn, withPermission, type Requirement } from './routeAuth';

const none: PermissionSet = {
  canRead: false, canWrite: false, canChangeIdentity: false, canDelete: false,
  canAssignRoles: false, assignableRoles: [], createableEntityTypes: [],
};
const all: PermissionSet = {
  canRead: true, canWrite: true, canChangeIdentity: true, canDelete: true,
  canAssignRoles: true, assignableRoles: ['contact'], createableEntityTypes: ['nucleus'],
};

const grants: [Requirement, Partial<PermissionSet>][] = [
  ['read', { canRead: true }],
  ['write', { canWrite: true }],
  ['delete', { canDelete: true }],
  ['assignRoles', { canAssignRoles: true }],
  ['createNucleus', { createableEntityTypes: ['nucleus'] }],
];

const handler = vi.fn(async () => NextResponse.json({ ok: true }));
const allow = (p: PermissionSet) => vi.mocked(getNucleusPermissions).mockResolvedValue(p);

beforeEach(() => {
  vi.resetAllMocks();
  handler.mockImplementation(async () => NextResponse.json({ ok: true }));
});

describe('requireSignedIn', () => {
  // #510: Clerk lets a token through for 5 seconds after it expires; cluster-notebook doesn't, and its refusal looks like a real one.
  it.each([[60, null], [6, null], [4, 401], [0, 401], [-3, 401]])('a token with %i seconds left: %s', async (left, status) => {
    const claims = { exp: Math.floor(Date.now() / 1000) + left };
    vi.mocked(auth).mockResolvedValue({ userId: 'u1', sessionClaims: claims } as unknown as Awaited<ReturnType<typeof auth>>);
    expect((await requireSignedIn())?.status ?? null).toBe(status);
  });

  it('401 without a user', async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as Awaited<ReturnType<typeof auth>>);
    const res = await requireSignedIn();
    expect(res?.status).toBe(401);
    expect(await res?.json()).toEqual({ error: 'Not authenticated' });
  });

  it('null with a user', async () => {
    vi.mocked(auth).mockResolvedValue({ userId: 'user_test' } as Awaited<ReturnType<typeof auth>>);
    expect(await requireSignedIn()).toBeNull();
  });
});

describe.each(grants)('withPermission %s', (required, grant) => {
  it('runs the handler when that permission alone is held', async () => {
    const permissions = { ...none, ...grant };
    allow(permissions);
    const res = await withPermission('Alpha', required, handler);
    expect(res.status).toBe(200);
    expect(getNucleusPermissions).toHaveBeenCalledWith('Alpha');
    expect(handler).toHaveBeenCalledWith(permissions);
  });

  it('403 without it, even with every other permission, and the handler does not run', async () => {
    const missing = Object.fromEntries(Object.keys(grant).map(k => [k, none[k as keyof PermissionSet]]));
    allow({ ...all, ...missing });
    const res = await withPermission('Alpha', required, handler);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'Access denied' });
    expect(handler).not.toHaveBeenCalled();
  });
});

describe('withPermission', () => {
  it('does not start the handler until the lookup has answered', async () => {
    let answer!: (p: PermissionSet) => void;
    vi.mocked(getNucleusPermissions).mockReturnValue(new Promise(resolve => { answer = resolve; }));
    const pending = withPermission('Alpha', 'read', handler);
    await Promise.resolve();
    expect(handler).not.toHaveBeenCalled();
    answer(all);
    await pending;
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('uses the given 403 text', async () => {
    allow(none);
    const res = await withPermission('Alpha', 'write', handler, { denied: 'No.' });
    expect(await res.json()).toEqual({ error: 'No.' });
  });

  it('a failed lookup does not run the handler', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(getNucleusPermissions).mockRejectedValue(new Error('upstream down'));
    const res = await withPermission('Alpha', 'read', handler);
    expect(res.status).toBe(502);
    expect(handler).not.toHaveBeenCalled();
  });

  it('an unknown requirement does not run the handler', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    allow(all);
    const res = await withPermission('Alpha', 'other' as Requirement, handler);
    expect(res.status).toBe(502);
    expect(handler).not.toHaveBeenCalled();
  });

  it('maps a rejection from the handler with the given error options', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    allow(all);
    handler.mockRejectedValueOnce(new ClusterNotebookForbiddenError('no'));
    const forbidden = await withPermission('Alpha', 'write', handler, { errors: { forbidden: 'Not yours.' } });
    expect(forbidden.status).toBe(403);
    expect(await forbidden.json()).toEqual({ error: 'Not yours.' });

    handler.mockRejectedValueOnce(new ClusterNotebookCodedError('raw', 'NAME_TAKEN', 'raw'));
    const coded = await withPermission('Alpha', 'write', handler, { errors: { messages: { NAME_TAKEN: 'Taken.' } } });
    expect(coded.status).toBe(409);
    expect(await coded.json()).toEqual({ error: 'Taken.', code: 'NAME_TAKEN' });
  });
});
