import { NextResponse, type NextRequest } from 'next/server';
import { checkSrpActivities } from '@/lib/clusterNotebook';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { requireSignedIn } from '@/lib/routeAuth';

// Ask SRP for a person's activities, or the state of the check already asked for (#323). The page calls it when a
// person's activities are opened and again while the check waits or runs. No nucleus: cluster-notebook allows it by
// findPeople's rule and answers FORBIDDEN otherwise, so its answer is the permission check.
export async function POST(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  const body = await req.json().catch(() => ({}));
  const individualId = typeof body?.individualId === 'string' ? body.individualId : '';
  if (!individualId) return NextResponse.json({ error: 'Missing parameter' }, { status: 400 });
  try {
    return NextResponse.json({ srpActivities: await checkSrpActivities(individualId) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e, { forbidden: "You can't see this person's activities in SRP." });
  }
}
