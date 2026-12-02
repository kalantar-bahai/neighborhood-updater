import { NextResponse, type NextRequest } from 'next/server';
import { recordLocation } from '@/lib/clusterNotebook';
import { requireSignedIn, withPermission } from '@/lib/routeAuth';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';

// "Record location here" in Edit details (person edit stage 4b): the phone's position for the person's address. As
// with saving details, the edit right is on the person, which cluster-notebook checks; this route requires only that
// the caller can see the nucleus the person was opened from.
const between = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

export async function POST(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const body = await req.json().catch(() => null);
  const { nucleus = null, individualId, lat, lng, accuracy } = body ?? {};
  if ((nucleus !== null && (typeof nucleus !== 'string' || !nucleus)) || typeof individualId !== 'string' || !individualId) {
    return NextResponse.json({ error: 'Missing parameter' }, { status: 400 });
  }
  if (!between(lat, -90, 90) || !between(lng, -180, 180) || !between(accuracy, 0, Number.MAX_VALUE)) {
    return NextResponse.json({ error: 'Bad location' }, { status: 400 });
  }

  // Without a nucleus (a person opened from Home's search, #220): cluster-notebook checks the edit right on the person.
  if (nucleus === null) {
    try {
      return NextResponse.json({ location: await recordLocation(individualId, lat, lng, accuracy) });
    } catch (e: unknown) {
      return clusterNotebookErrorResponse(e, { forbidden: "You can't edit this person.", messages: { NOT_FOUND: 'Person not found.' } });
    }
  }

  return withPermission(nucleus, 'read', async () => {
    const location = await recordLocation(individualId, lat, lng, accuracy);
    return NextResponse.json({ location });
  }, { errors: { forbidden: "You can't edit this person.", messages: { NOT_FOUND: 'Person not found.' } } });
}
