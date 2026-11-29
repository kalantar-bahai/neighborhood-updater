import { NextResponse, type NextRequest } from 'next/server';
import { getPersonDetails } from '@/lib/clusterNotebook';
import { requireSignedIn, withPermission } from '@/lib/routeAuth';

// One person's details for the People card's expanded view. 404 also covers "not permitted": cluster-notebook
// returns null both for an unknown person or nucleus and for a caller who can't see the details, and the card
// shows nothing for either case.
export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const nucleus = req.nextUrl.searchParams.get('nucleus');
  const individualId = req.nextUrl.searchParams.get('individualId');
  if (!nucleus || !individualId) return NextResponse.json({ error: 'Missing parameter' }, { status: 400 });

  return withPermission(nucleus, 'read', async () => {
    const details = await getPersonDetails(individualId, nucleus);
    if (details === null) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json({ details });
  });
}
