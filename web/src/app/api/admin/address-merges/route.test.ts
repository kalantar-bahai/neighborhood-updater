import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('../../routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { ClusterNotebookCodedError } from '@/lib/clusterNotebook/request';
import { get, send } from '../../routeTestSupport';
import { DELETE, GET, POST } from './route';

const cluster = 'North';
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(cn.getAdminClusters).mockResolvedValue([{ name: cluster }] as never);
});

describe('/api/admin/address-merges (stage 4b)', () => {
  it('lists, merges and undoes', async () => {
    vi.mocked(cn.addressAliases).mockResolvedValue([]);
    expect(await (await GET(get('admin/address-merges', `?cluster=${cluster}`))).json()).toEqual({ aliases: [] });
    vi.mocked(cn.mergeAddressNames).mockResolvedValue({ kind: 'STREET' } as never);
    await POST(send('admin/address-merges', 'POST', { cluster, kind: 'STREET', alias: ' Elmwood St ', name: 'Elm Street' }));
    expect(cn.mergeAddressNames).toHaveBeenCalledWith(cluster, 'STREET', 'Elmwood St', 'Elm Street');
    vi.mocked(cn.unmergeAddressNames).mockResolvedValue(true);
    await DELETE(send('admin/address-merges', 'DELETE', { cluster, kind: 'BUILDING', alias: 'Elm Apts' }));
    expect(cn.unmergeAddressNames).toHaveBeenCalledWith(cluster, 'BUILDING', 'Elm Apts');
  });
  it('refuses a bad kind or a missing name without calling the backend', async () => {
    expect((await POST(send('admin/address-merges', 'POST', { cluster, kind: 'ROAD', alias: 'a', name: 'b' }))).status).toBe(400);
    expect((await POST(send('admin/address-merges', 'POST', { cluster, kind: 'STREET', alias: ' ', name: 'b' }))).status).toBe(400);
    expect((await DELETE(send('admin/address-merges', 'DELETE', { cluster, kind: 'STREET' }))).status).toBe(400);
    expect(cn.mergeAddressNames).not.toHaveBeenCalled();
    expect(cn.unmergeAddressNames).not.toHaveBeenCalled();
  });
  it('words a coded refusal', async () => {
    vi.mocked(cn.mergeAddressNames).mockRejectedValue(new ClusterNotebookCodedError('m', 'ADDRESS_MERGE_SAME', 'u'));
    const res = await POST(send('admin/address-merges', 'POST', { cluster, kind: 'STREET', alias: 'Elm St', name: 'Elm Street' }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Those are already the same name.', code: 'ADDRESS_MERGE_SAME' });
  });
});
