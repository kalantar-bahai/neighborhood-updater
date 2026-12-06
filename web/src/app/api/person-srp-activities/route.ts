import { NextResponse, type NextRequest } from 'next/server';
import { checkSrpActivities, getAdminClusters } from '@/lib/clusterNotebook';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { requireSignedIn } from '@/lib/routeAuth';

// Ask SRP for a person's activities, or the state of the check already asked for (#323). Only on an Administrator's
// click (owner, 2026-12-06, #327), then again while the check waits or runs. Administrator of any cluster here; beyond
// that cluster-notebook allows it by findPeople's rule and answers FORBIDDEN otherwise.
export async function POST(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  const body = await req.json().catch(() => ({}));
  const individualId = typeof body?.individualId === 'string' ? body.individualId : '';
  if (!individualId) return NextResponse.json({ error: 'Missing parameter' }, { status: 400 });
  try {
    if ((await getAdminClusters()).length === 0) {
      return NextResponse.json({ error: 'Only an Administrator can check SRP here.' }, { status: 403 });
    }
    return NextResponse.json({ srpActivities: await checkSrpActivities(individualId) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e, { forbidden: "You can't see this person's activities in SRP." });
  }
}
