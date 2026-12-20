import { NextResponse, type NextRequest } from 'next/server';
import { getPlace } from '@/lib/clusterNotebook';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { requireSignedIn } from '@/lib/routeAuth';

// A locality's or cluster's page (#493). Who may open it is cluster-notebook's own rule, by role and place, and not
// canRead (true for every place above a role), so it isn't checked here: no place comes back when they may not.
export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const id = req.nextUrl.searchParams.get('id')?.trim();
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });
  try {
    const place = await getPlace(id);
    if (!place) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json({ place });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
