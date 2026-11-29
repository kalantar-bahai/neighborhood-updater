import { NextRequest } from 'next/server';
import type { PermissionSet } from '@/lib/access';

export const perms = (over: Partial<PermissionSet> = {}): PermissionSet => ({
  canRead: true, canWrite: true, canChangeIdentity: false, canDelete: false, canAssignRoles: true,
  assignableRoles: [], createableEntityTypes: [], ...over,
});
export const NONE = perms({
  canRead: false, canWrite: false, canChangeIdentity: false, canDelete: false, canAssignRoles: false,
  assignableRoles: [], createableEntityTypes: [],
});

const base = 'http://localhost/api/';
export const get = (path: string, query = '') => new NextRequest(`${base}${path}${query}`);
export const send = (path: string, method: string, body?: unknown, query = '') =>
  new NextRequest(`${base}${path}${query}`, { method, body: body === undefined ? undefined : JSON.stringify(body) });

// Factory for vi.mock('@/lib/clusterNotebook'): keeps the real error classes and pure helpers, replaces
// every other function with a spy, so no backend call can happen.
export async function backendMock(vi: typeof import('vitest').vi) {
  const actual = await vi.importActual<Record<string, unknown>>('@/lib/clusterNotebook');
  const out: Record<string, unknown> = { ...actual };
  const keep = new Set(['individualDisplayName']);
  for (const [k, v] of Object.entries(actual)) {
    if (typeof v === 'function' && !/^[A-Z]/.test(k) && !keep.has(k)) out[k] = vi.fn();
  }
  return out;
}
