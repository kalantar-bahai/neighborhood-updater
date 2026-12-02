import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('./routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { get } from './routeTestSupport';
import { GET } from './item-entries/route';

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);
});

// Quick fill for entries by year (Summer of Service, cluster-notebook #206).
describe('item-entries GET', () => {
  it('signed out: 401, nothing asked', async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as Awaited<ReturnType<typeof auth>>);
    expect((await GET(get('item-entries', '?definitionId=d1'))).status).toBe(401);
    expect(cn.itemEntryYears).not.toHaveBeenCalled();
  });
  it('without an item: 400', async () => {
    expect((await GET(get('item-entries', ''))).status).toBe(400);
  });
  it('answers the years for an item', async () => {
    vi.mocked(cn.itemEntryYears).mockResolvedValue([2026, 2025]);
    const res = await GET(get('item-entries', '?definitionId=d1'));
    expect(await res.json()).toEqual({ years: [2026, 2025] });
    expect(cn.itemEntryYears).toHaveBeenCalledWith('d1');
  });
  it('answers the combinations for a year', async () => {
    const choices = [{ program: 'p1', name: 'Oak', session: 2, people: 3 }];
    vi.mocked(cn.itemEntryChoices).mockResolvedValue(choices);
    const res = await GET(get('item-entries', '?definitionId=d1&year=2026'));
    expect(await res.json()).toEqual({ choices });
    expect(cn.itemEntryChoices).toHaveBeenCalledWith('d1', 2026);
  });
  it('a year that is not a whole number: 400', async () => {
    expect((await GET(get('item-entries', '?definitionId=d1&year=20x6'))).status).toBe(400);
    expect(cn.itemEntryChoices).not.toHaveBeenCalled();
  });
  it('a refusal is a 403 the editor falls back from, not a crash', async () => {
    vi.mocked(cn.itemEntryYears).mockRejectedValue(new cn.ClusterNotebookForbiddenError('no'));
    expect((await GET(get('item-entries', '?definitionId=d1'))).status).toBe(403);
  });
});
