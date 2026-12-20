import { NextResponse, type NextRequest } from 'next/server';
import { requireSignedIn } from '@/lib/routeAuth';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { canMergePeople, checkSrpActivities } from '@/lib/clusterNotebook';

// The merge preview's check of the removed person's activities in SRP (owner's Q150 C, #338): asked once when the preview
// for a pair opens (an Administrator's deliberate choice of two people), and again only on Try again after a failure.
// While a check is pending, or for 6 hours after one, cluster-notebook returns the existing state without asking SRP.
const FORBIDDEN = 'Only an Administrator can merge people.';

export async function POST(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  const body = await req.json().catch(() => ({}));
  const individualId = typeof body.individualId === 'string' ? body.individualId.trim() : '';
  try {
    if (!(await canMergePeople())) return NextResponse.json({ error: FORBIDDEN }, { status: 403 });
    if (!individualId) return NextResponse.json({ error: 'Missing person' }, { status: 400 });
    return NextResponse.json({ srpActivities: await checkSrpActivities(individualId) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e, { forbidden: FORBIDDEN });
  }
}
