import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('../../routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { ClusterNotebookCodedError } from '@/lib/clusterNotebook/request';
import { get, send } from '../../routeTestSupport';
import { GET, PATCH, POST } from './route';

const cluster = 'North';
const input = { name: 'School', kind: 'VALUE' };
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(cn.getAdminClusters).mockResolvedValue([{ name: cluster }] as never);
});

describe('/api/admin/items', () => {
  it('lists the cluster\'s definitions, retired ones included', async () => {
    vi.mocked(cn.itemDefinitions).mockResolvedValue([{ id: 'd1' }] as never);
    const res = await GET(get('admin/items', `?cluster=${cluster}`));
    expect(await res.json()).toEqual({ definitions: [{ id: 'd1' }] });
    expect(cn.itemDefinitions).toHaveBeenCalledWith(cluster, true);
  });
  it('creates, updates, retires and restores', async () => {
    vi.mocked(cn.createItemDefinition).mockResolvedValue({ id: 'd1' } as never);
    expect((await POST(send('admin/items', 'POST', { cluster, input }))).status).toBe(200);
    expect(cn.createItemDefinition).toHaveBeenCalledWith(cluster, input);
    vi.mocked(cn.updateItemDefinition).mockResolvedValue({ id: 'd1' } as never);
    await PATCH(send('admin/items', 'PATCH', { cluster, id: 'd1', input }));
    expect(cn.updateItemDefinition).toHaveBeenCalledWith('d1', input);
    vi.mocked(cn.retireItemDefinition).mockResolvedValue({ id: 'd1' } as never);
    await PATCH(send('admin/items', 'PATCH', { cluster, id: 'd1', action: 'retire' }));
    expect(cn.retireItemDefinition).toHaveBeenCalledWith('d1');
    vi.mocked(cn.restoreItemDefinition).mockResolvedValue({ id: 'd1' } as never);
    await PATCH(send('admin/items', 'PATCH', { cluster, id: 'd1', action: 'restore' }));
    expect(cn.restoreItemDefinition).toHaveBeenCalledWith('d1');
  });
  it('refuses a missing input or id', async () => {
    expect((await POST(send('admin/items', 'POST', { cluster }))).status).toBe(400);
    expect((await PATCH(send('admin/items', 'PATCH', { cluster, input }))).status).toBe(400);
    expect((await PATCH(send('admin/items', 'PATCH', { cluster, id: 'd1', action: 'other' }))).status).toBe(400);
  });
  it('words a coded refusal', async () => {
    vi.mocked(cn.updateItemDefinition).mockRejectedValue(new ClusterNotebookCodedError('err', 'KIND_IN_USE', 'kind in use'));
    const res = await PATCH(send('admin/items', 'PATCH', { cluster, id: 'd1', input }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "The kind can't change once people have values.", code: 'KIND_IN_USE' });
  });
});
