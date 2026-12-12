import { NextResponse, type NextRequest } from 'next/server';
import { getMoveContext, moveIndividuals } from '@/lib/clusterNotebook';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { moveResultError, pickMoveResult } from '@/lib/people';
import { placeFor } from '@/lib/newActivityPerson';
import { requireSignedIn } from '@/lib/routeAuth';

// Move a person, or place someone with no nucleus, from the person view (Q191: Move to another nucleus…, Add to a
// nucleus…). To the nucleus's own place, the whole household together (withHousehold, as the People card's moves).
// Who may is cluster-notebook's (authorization.can_move_individual; PersonDetails.canMove says whether anywhere).
export async function POST(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  const body = await req.json().catch(() => ({}));
  const individualId = typeof body?.individualId === 'string' ? body.individualId : '';
  const nucleus = typeof body?.nucleus === 'string' ? body.nucleus : '';
  if (!individualId || !nucleus) return NextResponse.json({ error: 'Missing person or nucleus' }, { status: 400 });
  try {
    const place = placeFor((await getMoveContext(nucleus))?.location ?? null);
    if (place.kind !== 'here') return NextResponse.json({ error: `${nucleus} has no place of its own to move people to.` }, { status: 400 });
    const results = await moveIndividuals([individualId], place.locationId, true);
    const mine = pickMoveResult(results, individualId);
    const error = mine ? moveResultError(mine) : 'The move didn\'t happen';
    if (error) return NextResponse.json({ error }, { status: 409 });
    return NextResponse.json({ moved: true });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e, { forbidden: "You can't move this person" });
  }
}
