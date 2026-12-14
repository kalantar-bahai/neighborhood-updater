import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('../routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { get, send } from '../routeTestSupport';
import { GET, POST } from './srp-send/route';

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(cn.getAdminClusters).mockResolvedValue([{ name: 'Testville' }] as never);
});

// Add to SRP (cluster-notebook #478).
describe('admin srp-send', () => {
  it('GET: one person, who would go and what blocks it; 404 for an unknown person', async () => {
    vi.mocked(cn.getAdminPersonSend).mockResolvedValue({ srpSendPeople: [] } as never);
    expect(await (await GET(get('admin/srp-send', '?cluster=Testville&individualId=p1'))).json()).toEqual({ person: { srpSendPeople: [] } });
    expect(cn.getAdminPersonSend).toHaveBeenCalledWith('p1');
    vi.mocked(cn.getAdminPersonSend).mockResolvedValue(null);
    expect((await GET(get('admin/srp-send', '?cluster=Testville&individualId=p1'))).status).toBe(404);
  });
  it('POST: send, cancel or settle by the person; anything else is refused', async () => {
    for (const [action, fn] of [['send', cn.sendPersonToSrp], ['cancel', cn.cancelSendPersonToSrp], ['settle', cn.settleSendPersonToSrp]] as const) {
      vi.mocked(fn).mockResolvedValue({ id: 's1' } as never);
      const res = await POST(send('admin/srp-send', 'POST', { cluster: 'Testville', individualId: 'p1', action }));
      expect(await res.json()).toEqual({ send: { id: 's1' } });
      expect(fn).toHaveBeenCalledWith('p1');
    }
    expect((await POST(send('admin/srp-send', 'POST', { cluster: 'Testville', individualId: 'p1', action: 'delete' }))).status).toBe(400);
  });
  it('a refusal: our words for the gate, else cluster-notebook\'s message, with the code', async () => {
    vi.mocked(cn.sendPersonToSrp).mockRejectedValue(new cn.ClusterNotebookCodedError('x', 'NOT_YET_AVAILABLE', 'closed'));
    let res = await POST(send('admin/srp-send', 'POST', { cluster: 'Testville', individualId: 'p1', action: 'send' }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Not yet: only one family can be sent until the first has been checked in SRP.', code: 'NOT_YET_AVAILABLE' });
    vi.mocked(cn.sendPersonToSrp).mockRejectedValue(new cn.ClusterNotebookCodedError('x', 'MISSING_SEX', 'Sex must be female or male.'));
    res = await POST(send('admin/srp-send', 'POST', { cluster: 'Testville', individualId: 'p1', action: 'send' }));
    expect(await res.json()).toEqual({ error: 'Sex must be female or male.', code: 'MISSING_SEX' });
  });
});
