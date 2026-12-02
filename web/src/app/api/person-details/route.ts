import { NextResponse, type NextRequest } from 'next/server';
import { getNucleusId, getPersonDetails, updatePersonDetails } from '@/lib/clusterNotebook';
import { parsePatch } from '@/lib/personEditBody';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { requireSignedIn, withPermission } from '@/lib/routeAuth';

// One person's details for the People card's expanded view. 404 also covers "not permitted": cluster-notebook
// returns null both for an unknown person or nucleus and for a caller who can't see the details, and the card
// shows nothing for either case.
export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const nucleus = req.nextUrl.searchParams.get('nucleus');
  const individualId = req.nextUrl.searchParams.get('individualId');
  if (!individualId) return NextResponse.json({ error: 'Missing parameter' }, { status: 400 });

  // Without a nucleus (Home's person search, #220): confirmed with cluster-notebook 2026-12-02, it opens anyone the
  // search returns, and null for anyone else, so the server's answer is the permission check.
  if (!nucleus) {
    try {
      const details = await getPersonDetails(individualId, null);
      if (details === null) return NextResponse.json({ error: 'Not found' }, { status: 404 });
      return NextResponse.json({ details });
    } catch (e: unknown) {
      return clusterNotebookErrorResponse(e);
    }
  }

  return withPermission(nucleus, 'read', async () => {
    const details = await getPersonDetails(individualId, nucleus);
    if (details === null) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json({ details });
  });
}

// Save one person's basic details ("Edit details"), all changed fields in one call. The edit right is on the
// person (their place's neighbourhood, as for moves), which cluster-notebook checks; this route requires only
// that the caller can see the nucleus the person was opened from.
export async function PATCH(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const body = await req.json().catch(() => null);
  const nucleus = body?.nucleus ?? null;
  const individualId = body?.individualId;
  if ((nucleus !== null && (typeof nucleus !== 'string' || !nucleus)) || typeof individualId !== 'string' || !individualId) {
    return NextResponse.json({ error: 'Missing parameter' }, { status: 400 });
  }
  const patch = parsePatch(body.patch);
  if ('error' in patch) return NextResponse.json({ error: patch.error }, { status: 400 });

  // Without a nucleus (a person opened from Home's search, #220): cluster-notebook checks canEdit on the person.
  if (nucleus === null) {
    try {
      return NextResponse.json({ details: await updatePersonDetails(individualId, null, patch) });
    } catch (e: unknown) {
      return clusterNotebookErrorResponse(e, { forbidden: "You can't edit this person.", messages: { NOT_FOUND: 'Person not found.' } });
    }
  }

  return withPermission(nucleus, 'read', async () => {
    const nucleusId = await getNucleusId(nucleus);
    if (nucleusId === null) return NextResponse.json({ error: 'Nucleus not found.' }, { status: 404 });
    const details = await updatePersonDetails(individualId, nucleusId, patch);
    return NextResponse.json({ details });
  }, { errors: { forbidden: "You can't edit this person.", messages: { NOT_FOUND: 'Person not found.' } } });
}
