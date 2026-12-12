import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/adminAccess';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { searchPeople } from '@/lib/clusterNotebook';
import { removeCandidates } from '@/lib/mergePreview';

// Find people in one cluster by name (Admin page, Roles card). archived=1 (the merge page's Remove side, #364): archived
// people too, but only those archived in SRP, the only ones a merge can remove.
export async function GET(req: NextRequest) {
  const cluster = req.nextUrl.searchParams.get('cluster') ?? '';
  const q = (req.nextUrl.searchParams.get('q') ?? '').trim();
  try {
    const admin = await requireAdmin(cluster);
    if (admin instanceof NextResponse) return admin;
    if (!q) return NextResponse.json({ error: 'Missing search text' }, { status: 400 });
    const archived = req.nextUrl.searchParams.get('archived') === '1';
    const people = await searchPeople(cluster, q, 20, archived);
    return NextResponse.json({ people: archived ? removeCandidates(people) : people });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
