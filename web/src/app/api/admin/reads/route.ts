import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/adminAccess';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import {
  abandonSrpRead, ClusterNotebookCodedError, getLastReads, getSrpClusterReadPlan, getSrpReadGroups, getSrpReadLocalities, getSrpReadRequests, requestSrpClusterRead, requestSrpCount, requestSrpLocalities, requestSrpRead, resumeSrpRead,
} from '@/lib/clusterNotebook';
import { canAsk, countAll, earlierPartText, READ_CHOICES, type ReadChoice, skipLines } from '@/lib/srpReads';

const FORBIDDEN = 'Only an Administrator can ask for reads of SRP.';

// How current our copy of SRP is for one cluster's localities (Admin page, "SRP reads" card, #264), and the cluster's
// newest read requests (#311), every locality held (#468), and its newest cluster reads (#554).
export async function GET(req: NextRequest) {
  const cluster = req.nextUrl.searchParams.get('cluster') ?? '';
  try {
    const admin = await requireAdmin(cluster);
    if (admin instanceof NextResponse) return admin;
    // ?plan=<what> (#559, #561): what a read of all localities would do, from cluster-notebook's plan: how many first
    // reads it includes, how many localities it asks for, and what it skips, in the card's words.
    const planned = req.nextUrl.searchParams.get('plan');
    if (planned !== null) {
      const what = READ_CHOICES.find(c => c.key === planned && c.key !== 'COUNT')?.key;
      if (!what || what === 'COUNT') return NextResponse.json({ error: 'Choose what to read.' }, { status: 400 });
      const plan = await getSrpClusterReadPlan(cluster, what);
      return NextResponse.json({ firstReads: plan.firstReads, asks: plan.asks.length, skipped: skipLines(plan.skipped, what) });
    }
    const [reads, requests, localities, groups] = await Promise.all([
      getLastReads(), getSrpReadRequests(cluster, 10), getSrpReadLocalities(cluster), getSrpReadGroups(cluster, 5),
    ]);
    return NextResponse.json({ reads: reads.filter(r => r.cluster === cluster), requests, localities, groups });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}

// Ask for a read or a count of one locality or of all of them (#468), or a read of the cluster itself, or resume or
// abandon a paused one (#311), or cancel a waiting one (#481). Always the cluster the card is for.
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
      // All localities (#554): one cluster read, which cluster-notebook files and skips; a count stays one per locality.
      if (body.all === true && what !== 'COUNT') {
        const group = await requestSrpClusterRead(cluster, what);
        return NextResponse.json({ asked: group.requests.map(r => r.locality), refused: [], skipped: skipLines(group.skipped, what) });
      }
      const localities = await getSrpReadLocalities(cluster);
      if (body.all === true) return await askAll(cluster, countAll(localities).ask, what);
      // Only a locality of the cluster this card is for.
      const chosen = localities.find(l => l.locality === body.locality);
      if (!chosen || !canAsk(chosen, what)) return NextResponse.json({ error: 'Choose a locality of this cluster.' }, { status: 400 });
      await askOne(cluster, chosen.locality, what);
      return NextResponse.json({ asked: [chosen.locality], refused: [] });
    }
    if (body.action === 'cluster') return NextResponse.json({ request: await requestSrpLocalities(cluster) });
    if ((body.action === 'resume' || body.action === 'abandon') && body.id) {
      const request = body.action === 'resume' ? await resumeSrpRead(body.id) : await abandonSrpRead(body.id);
      return NextResponse.json({ request });
    }
    // A waiting request: the same call as abandon, but its own words when it is too late (#481).
    if (body.action === 'cancel' && body.id) return NextResponse.json({ request: await abandonSrpRead(body.id) });
    return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
  } catch (e: unknown) {
    if (body.action === 'cancel') return clusterNotebookErrorResponse(e, { forbidden: FORBIDDEN, messages: { NOT_PAUSED: 'Too late to cancel: it has already started.' } });
    return body.action === 'cluster'
      ? clusterNotebookErrorResponse(e, { forbidden: FORBIDDEN, messages: { READ_OPEN: 'The cluster and locality details are already being updated.' } })
      : refusal(e, body.what);
  }
}

const askOne = (cluster: string, locality: string, what: ReadChoice) =>
  what === 'COUNT' ? requestSrpCount(cluster, locality) : requestSrpRead(cluster, locality, what);

// A count of all localities: one request per locality, in order (the worker reads them one after another). A refusal is about its own locality, so
// the rest are still asked for; anything else (no connection, not allowed) ends it.
async function askAll(cluster: string, localities: string[], what: ReadChoice) {
  const asked: string[] = [];
  const refused: { locality: string; error: string }[] = [];
  for (const locality of localities) {
    try {
      await askOne(cluster, locality, what);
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
