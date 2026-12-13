import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('./routeTestSupport')).backendMock(vi));
vi.mock('@/lib/access', () => ({ getNucleusPermissions: vi.fn(async () => ({ canRead: true, canWrite: true })) }));

import * as cn from '@/lib/clusterNotebook';
import { get, send } from './routeTestSupport';
import { DELETE, GET, POST } from './person-notes/route';

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(cn.getPersonNotes).mockResolvedValue({ notes: [], more: false });
  vi.mocked(cn.getNucleusId).mockResolvedValue('n1');
});

// Notes on people (Q194).
describe('person-notes', () => {
  it('GET from Home: by the person alone; older than the last shown', async () => {
    const res = await GET(get('person-notes', '?individualId=p1&before=x9'));
    expect(await res.json()).toEqual({ notes: [], more: false });
    expect(cn.getPersonNotes).toHaveBeenCalledWith('p1', null, 'x9');
  });
  it('GET from a nucleus page: by that nucleus, as the details are read', async () => {
    await GET(get('person-notes', '?individualId=p1&nucleus=Maple%20Court'));
    expect(cn.getPersonNotes).toHaveBeenCalledWith('p1', 'n1', null);
  });
  it('GET not visible: 404', async () => {
    vi.mocked(cn.getPersonNotes).mockResolvedValue(null);
    expect((await GET(get('person-notes', '?individualId=p1'))).status).toBe(404);
  });
  it('POST adds; a blank or too long note in words', async () => {
    vi.mocked(cn.addPersonNote).mockResolvedValue({ id: 'x' } as never);
    expect(await (await POST(send('person-notes', 'POST', { individualId: 'p1', text: 'Met at the devotional.' }))).json()).toEqual({ note: { id: 'x' } });
    expect(cn.addPersonNote).toHaveBeenCalledWith('p1', 'Met at the devotional.', false);
    vi.mocked(cn.addPersonNote).mockRejectedValue(new cn.ClusterNotebookCodedError('x', 'NOTE_TOO_LONG', 'x'));
    const res = await POST(send('person-notes', 'POST', { individualId: 'p1', text: 'x' }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('At most 2000 characters.');
  });
  it('POST may fill in the "Added." note (the popup after Add person)', async () => {
    vi.mocked(cn.addPersonNote).mockResolvedValue({ id: 'x' } as never);
    await POST(send('person-notes', 'POST', { individualId: 'p1', text: 'Neighbour of Ben.', fillAddedNote: true }));
    expect(cn.addPersonNote).toHaveBeenCalledWith('p1', 'Neighbour of Ben.', true);
  });
  it('DELETE removes; refused in words', async () => {
    vi.mocked(cn.deletePersonNote).mockResolvedValue(true);
    expect((await DELETE(send('person-notes', 'DELETE', { noteId: 'x' }))).status).toBe(200);
    expect(cn.deletePersonNote).toHaveBeenCalledWith('x');
    vi.mocked(cn.deletePersonNote).mockRejectedValue(new cn.ClusterNotebookForbiddenError('no'));
    expect((await (await DELETE(send('person-notes', 'DELETE', { noteId: 'x' }))).json()).error).toBe("You can't delete this note.");
  });
  it('missing parts or signed out: nothing asked', async () => {
    expect((await GET(get('person-notes', ''))).status).toBe(400);
    expect((await POST(send('person-notes', 'POST', { individualId: 'p1' }))).status).toBe(400);
    vi.mocked(auth).mockResolvedValue({ userId: null } as Awaited<ReturnType<typeof auth>>);
    expect((await DELETE(send('person-notes', 'DELETE', { noteId: 'x' }))).status).toBe(401);
    expect(cn.deletePersonNote).not.toHaveBeenCalled();
  });
});
