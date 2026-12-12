import { NextResponse, type NextRequest } from 'next/server';
import { checkSrpActivities, getSrpActivities } from '@/lib/clusterNotebook';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { requireSignedIn } from '@/lib/routeAuth';

// POST asks SRP for a person's activities, or returns the state of the check already asked for (#323). The page calls it
// once, when a person's activities are opened. GET reads the latest check without ever starting one, for polling (#368):
// asking again while polling queued each failed check again, which logged the worker in to SRP over and over. No nucleus: cluster-notebook allows it by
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

export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  const individualId = req.nextUrl.searchParams.get('individualId') ?? '';
  if (!individualId) return NextResponse.json({ error: 'Missing parameter' }, { status: 400 });
  try {
    return NextResponse.json({ srpActivities: await getSrpActivities(individualId) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e, { forbidden: "You can't see this person's activities in SRP." });
  }
}
