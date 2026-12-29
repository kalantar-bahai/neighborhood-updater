import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('./routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { get } from './routeTestSupport';
import { GET } from './addresses/route';

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);
});

describe('addresses GET (#203)', () => {
  it('signed out: 401, nothing asked', async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as Awaited<ReturnType<typeof auth>>);
    expect((await GET(get('addresses', '?cluster=C&search=example'))).status).toBe(401);
    expect(cn.searchAddresses).not.toHaveBeenCalled();
  });
  it('a missing cluster is 400; under two characters answers nothing without asking', async () => {
    expect((await GET(get('addresses', '?search=example'))).status).toBe(400);
    const res = await GET(get('addresses', '?cluster=C&search=%20e%20'));
    expect(await res.json()).toEqual({ hits: [] });
    expect(cn.searchAddresses).not.toHaveBeenCalled();
  });
  it("passes the trimmed text and a limit of 20, and returns the server's hits", async () => {
    const hits = [{ address: '12 Example Lane', nucleus: { id: 'n1', name: 'Maple Court' }, placeName: 'Maple Court', peopleCount: 3 }];
    vi.mocked(cn.searchAddresses).mockResolvedValue(hits);
    const res = await GET(get('addresses', '?cluster=XX-001%20Cluster%20A&search=%2012%20example%20'));
    expect(cn.searchAddresses).toHaveBeenCalledWith('XX-001 Cluster A', '12 example', 20);
    expect(await res.json()).toEqual({ hits });
  });
  it('a server refusal is mapped, not a crash', async () => {
    vi.mocked(cn.searchAddresses).mockRejectedValue(new cn.ClusterNotebookForbiddenError('no'));
    expect((await GET(get('addresses', '?cluster=C&search=example'))).status).toBe(403);
  });
});
