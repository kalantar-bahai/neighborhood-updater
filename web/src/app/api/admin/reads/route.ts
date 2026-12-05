import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/adminAccess';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { abandonSrpRead, getLastReads, getSrpReadRequests, requestSrpRead, resumeSrpRead } from '@/lib/clusterNotebook';

// How current our copy of SRP is for one cluster's localities (Admin page, "SRP reads" card, #264), and the cluster's
// newest read requests (#311).
export async function GET(req: NextRequest) {
  const cluster = req.nextUrl.searchParams.get('cluster') ?? '';
  try {
    const admin = await requireAdmin(cluster);
    if (admin instanceof NextResponse) return admin;
    const [reads, requests] = await Promise.all([getLastReads(), getSrpReadRequests(cluster, 10)]);
    return NextResponse.json({ reads: reads.filter(r => r.cluster === cluster), requests });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}

// Ask for a read of one locality, or resume or abandon a paused one (#311, a stopgap before timed reads, Q77).
// cluster-notebook allows these to Administrators only; anyone else gets its FORBIDDEN as a 403.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({})) as { cluster?: string; action?: string; locality?: string; fullRosters?: boolean; id?: string };
  const cluster = body.cluster ?? '';
  try {
    const admin = await requireAdmin(cluster);
    if (admin instanceof NextResponse) return admin;
    if (body.action === 'request') {
      // Only a locality of the cluster this card is for.
      const known = (await getLastReads()).some(r => r.cluster === cluster && r.locality === body.locality);
      if (!body.locality || !known) return NextResponse.json({ error: 'Choose a locality of this cluster.' }, { status: 400 });
      return NextResponse.json({ request: await requestSrpRead(body.locality, body.fullRosters === true) });
    }
    if ((body.action === 'resume' || body.action === 'abandon') && body.id) {
      const request = body.action === 'resume' ? await resumeSrpRead(body.id) : await abandonSrpRead(body.id);
      return NextResponse.json({ request });
    }
    return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e, { forbidden: 'Only an Administrator can ask for reads of SRP.' });
  }
}
