import { NextResponse, type NextRequest } from 'next/server';
import { getMoveContext, getNucleusId, getPersonDetails, updatePersonDetails } from '@/lib/clusterNotebook';
import { placeFor } from '@/lib/newActivityPerson';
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
// OTHER_CLUSTER: a new neighborhood in another cluster (moveTo, cluster-notebook #433).
const SAVE_MESSAGES = { NOT_FOUND: 'Person not found.', OTHER_CLUSTER: 'This person is in another cluster.' };

export async function PATCH(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const body = await req.json().catch(() => null);
  const nucleus = body?.nucleus ?? null;
  const individualId = body?.individualId;
  if ((nucleus !== null && (typeof nucleus !== 'string' || !nucleus)) || typeof individualId !== 'string' || !individualId) {
    return NextResponse.json({ error: 'Missing parameter' }, { status: 400 });
  }
  // Q191 part C: a new neighborhood chosen in Edit details, moved to in the same save (cluster-notebook #433: the whole
  // household, all or nothing). The nucleus's own place is the moveTo. With one, a save may change no field.
  const moveToNucleus = typeof body.moveToNucleus === 'string' && body.moveToNucleus ? body.moveToNucleus : null;
  const onlyMove = moveToNucleus !== null && body.patch && typeof body.patch === 'object' && Object.keys(body.patch).length === 0;
  const patch = onlyMove ? {} : parsePatch(body.patch);
  if ('error' in patch) return NextResponse.json({ error: patch.error }, { status: 400 });
  let moveTo: string | null = null;
  if (moveToNucleus) {
    try {
      const place = placeFor((await getMoveContext(moveToNucleus))?.location ?? null);
      if (place.kind !== 'here') return NextResponse.json({ error: `${moveToNucleus} has no place of its own to move people to.` }, { status: 400 });
      moveTo = place.locationId;
    } catch (e: unknown) {
      return clusterNotebookErrorResponse(e);
    }
  }

  // Without a nucleus (a person opened from Home's search, #220): cluster-notebook checks canEdit on the person.
  if (nucleus === null) {
    try {
      return NextResponse.json({ details: await updatePersonDetails(individualId, null, patch, moveTo) });
    } catch (e: unknown) {
      return clusterNotebookErrorResponse(e, { forbidden: "You can't edit this person.", messages: SAVE_MESSAGES });
    }
  }

  return withPermission(nucleus, 'read', async () => {
    const nucleusId = await getNucleusId(nucleus);
    if (nucleusId === null) return NextResponse.json({ error: 'Nucleus not found.' }, { status: 404 });
    const details = await updatePersonDetails(individualId, nucleusId, patch, moveTo);
    return NextResponse.json({ details });
  }, { errors: { forbidden: "You can't edit this person.", messages: SAVE_MESSAGES } });
}
