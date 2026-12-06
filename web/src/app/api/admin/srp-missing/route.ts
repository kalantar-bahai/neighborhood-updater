import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/adminAccess';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { getSrpPeopleMissing, resolveSrpPersonMissing } from '@/lib/clusterNotebook';

// People a read of SRP no longer listed and who weren't found elsewhere in the cluster (Admin page, "Possibly deleted in
// SRP" card, #319, owner's Q133).
export async function GET(req: NextRequest) {
  const cluster = req.nextUrl.searchParams.get('cluster') ?? '';
  try {
    const admin = await requireAdmin(cluster);
    if (admin instanceof NextResponse) return admin;
    return NextResponse.json({ people: await getSrpPeopleMissing(cluster) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}

// Delete one of them, or mark them moved out of the cluster. cluster-notebook allows it to any Administrator for any
// cluster, so the route first checks the person is on this cluster's list.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({})) as { cluster?: string; individualId?: string; outcome?: string };
  const cluster = body.cluster ?? '';
  try {
    const admin = await requireAdmin(cluster);
    if (admin instanceof NextResponse) return admin;
    const outcome = body.outcome === 'DELETED' || body.outcome === 'MOVED_OUT' ? body.outcome : null;
    if (!body.individualId || !outcome) return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
    const listed = (await getSrpPeopleMissing(cluster)).some(p => p.individualId === body.individualId);
    if (!listed) return NextResponse.json({ error: 'This person is no longer on the list. The list has been refreshed.' }, { status: 409 });
    return NextResponse.json({ resolved: await resolveSrpPersonMissing(body.individualId, outcome) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e, { forbidden: 'Only an Administrator can remove people here.' });
  }
}
