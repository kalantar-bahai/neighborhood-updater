import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId: 'user_test' }) }));
vi.mock('@/lib/access', () => ({
  getNucleusPermissions: vi.fn(),
}));
vi.mock('@/lib/data', () => ({
  getRowData: vi.fn(), saveRowData: vi.fn(), createRowData: vi.fn(), deleteRowData: vi.fn(),
  CodedError: class CodedError extends Error {},
}));
vi.mock('@/lib/clusterNotebook', async () => {
  const actual = await vi.importActual<typeof import('@/lib/clusterNotebook')>('@/lib/clusterNotebook');
  return {
    ...actual,
    getNucleusFields: vi.fn(), getNucleusWorkers: vi.fn(), updateNucleusWorkers: vi.fn(),
    searchIndividuals: vi.fn(), createIndividual: vi.fn(), getAssignableRoleDetails: vi.fn(),
  };
});

import { getNucleusPermissions } from '@/lib/access';
import { ClusterNotebookForbiddenError } from '@/lib/clusterNotebook';
import * as nucleus from './nucleus/route';
import * as workers from './workers/route';
import * as individuals from './individuals/route';
import * as roles from './roles/route';

const url = (path: string, query = '') => `http://localhost/api/${path}${query}`;
const json = (path: string, method: string, body: unknown) =>
  new NextRequest(url(path), { method, body: JSON.stringify(body) });

const cases: [string, () => Promise<Response>][] = [
  ['nucleus GET', () => nucleus.GET(new NextRequest(url('nucleus', '?name=Alpha')))],
  ['nucleus POST', () => nucleus.POST(json('nucleus', 'POST', { name: 'Alpha', formData: {} }))],
  ['nucleus DELETE', () => nucleus.DELETE(new NextRequest(url('nucleus', '?name=Alpha'), { method: 'DELETE' }))],
  ['nucleus PUT', () => nucleus.PUT(json('nucleus', 'PUT', { formData: { identity: { cluster: 'North' } } }))],
  ['workers GET', () => workers.GET(new NextRequest(url('workers', '?nucleus=Alpha&type=promoter')))],
  ['workers POST', () => workers.POST(json('workers', 'POST', { nucleus: 'Alpha', type: 'promoter', personIds: [] }))],
  ['individuals GET', () => individuals.GET(new NextRequest(url('individuals', '?nucleus=Alpha')))],
  ['individuals POST', () => individuals.POST(json('individuals', 'POST', { nucleus: 'Alpha', name: 'Test Person' }))],
  ['roles GET', () => roles.GET(new NextRequest(url('roles', '?nucleus=Alpha')))],
];

describe('permission lookup failures', () => {
  beforeEach(() => {
    vi.mocked(getNucleusPermissions).mockReset();
  });

  it.each(cases)('%s answers with a JSON error body when the lookup throws', async (_name, call) => {
    vi.mocked(getNucleusPermissions).mockImplementation(async () => { throw new Error('upstream down'); });
    const res = await call();
    expect(res.status).toBe(502);
    expect((await res.json()).error).toBe('upstream down');
  });

  it.each(cases)('%s maps a forbidden lookup to 403 JSON', async (_name, call) => {
    vi.mocked(getNucleusPermissions).mockImplementation(async () => { throw new ClusterNotebookForbiddenError('no'); });
    const res = await call();
    expect(res.status).toBe(403);
    expect(typeof (await res.json()).error).toBe('string');
  });
});
