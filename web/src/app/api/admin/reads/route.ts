import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/adminAccess';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import {
  abandonSrpRead, ClusterNotebookCodedError, getLastReads, getSrpReadLocalities, getSrpReadRequests, requestSrpCount, requestSrpRead, resumeSrpRead,
} from '@/lib/clusterNotebook';
import { allLocalities, canAsk, earlierPartText, READ_CHOICES, type ReadChoice } from '@/lib/srpReads';

const FORBIDDEN = 'Only an Administrator can ask for reads of SRP.';

// How current our copy of SRP is for one cluster's localities (Admin page, "SRP reads" card, #264), and the cluster's
// newest read requests (#311) and every locality held (#468).
export async function GET(req: NextRequest) {
  const cluster = req.nextUrl.searchParams.get('cluster') ?? '';
  try {
    const admin = await requireAdmin(cluster);
    if (admin instanceof NextResponse) return admin;
    const [reads, requests, localities] = await Promise.all([getLastReads(), getSrpReadRequests(cluster, 10), getSrpReadLocalities(cluster)]);
    return NextResponse.json({ reads: reads.filter(r => r.cluster === cluster), requests, localities });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}

// Ask for a read or a count of one locality or of all of them (#468), or resume or abandon a paused one (#311, a stopgap before timed reads, Q77).
// cluster-notebook allows these to Administrators only; anyone else gets its FORBIDDEN as a 403.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({})) as { cluster?: string; action?: string; locality?: string; all?: boolean; what?: string; id?: string };
  const cluster = body.cluster ?? '';
  try {
    const admin = await requireAdmin(cluster);
    if (admin instanceof NextResponse) return admin;
    if (body.action === 'request') {
      const what = READ_CHOICES.find(c => c.key === body.what)?.key;
      if (!what) return NextResponse.json({ error: 'Choose what to read.' }, { status: 400 });
      const localities = await getSrpReadLocalities(cluster);
      if (body.all === true) return await askAll(allLocalities(localities, what).ask, what);
      // Only a locality of the cluster this card is for.
      const chosen = localities.find(l => l.locality === body.locality);
      if (!chosen || !canAsk(chosen, what)) return NextResponse.json({ error: 'Choose a locality of this cluster.' }, { status: 400 });
      await askOne(chosen.locality, what);
      return NextResponse.json({ asked: [chosen.locality], refused: [] });
    }
    if ((body.action === 'resume' || body.action === 'abandon') && body.id) {
      const request = body.action === 'resume' ? await resumeSrpRead(body.id) : await abandonSrpRead(body.id);
      return NextResponse.json({ request });
    }
    return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
  } catch (e: unknown) {
    return refusal(e, body.what);
  }
}

const askOne = (locality: string, what: ReadChoice) => what === 'COUNT' ? requestSrpCount(locality) : requestSrpRead(locality, what);

// One request per locality, in order (the worker reads them one after another). A refusal is about its own locality, so
// the rest are still asked for; anything else (no connection, not allowed) ends it.
async function askAll(localities: string[], what: ReadChoice) {
  const asked: string[] = [];
  const refused: { locality: string; error: string }[] = [];
  for (const locality of localities) {
    try {
      await askOne(locality, what);
      asked.push(locality);
    } catch (e: unknown) {
      if (!(e instanceof ClusterNotebookCodedError) && asked.length === 0) throw e;
      refused.push({ locality, error: (await refusal(e, what).json()).error });
      if (!(e instanceof ClusterNotebookCodedError)) break;
    }
  }
  return NextResponse.json({ asked, refused });
}

const refusal = (e: unknown, what?: string) =>
  clusterNotebookErrorResponse(e, { forbidden: FORBIDDEN, messages: { EARLIER_PART_NEVER_READ: earlierPartText(what as ReadChoice) } });
