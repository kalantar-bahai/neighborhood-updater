import { NextResponse, type NextRequest } from 'next/server';
import { getPlace, updatePlace } from '@/lib/clusterNotebook';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { placePatch } from '@/lib/place';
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

// One edited field, or several (#496). Who may edit is cluster-notebook's rule (canEditFields).
export async function PATCH(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const edit = placePatch(await req.json().catch(() => null));
  if (!edit) return NextResponse.json({ error: 'Missing or unknown change' }, { status: 400 });
  try {
    return NextResponse.json({ place: await updatePlace(edit.id, edit.patch) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
