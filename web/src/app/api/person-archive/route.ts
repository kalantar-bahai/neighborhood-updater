import { NextResponse, type NextRequest } from 'next/server';
import { archivePerson, unarchivePerson } from '@/lib/clusterNotebook';
import { requireSignedIn } from '@/lib/routeAuth';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { ARCHIVE_MESSAGES } from '@/lib/archive';

// Archive (POST) or unarchive (DELETE) a person (owner's Q172), from the Admin page or the person page. Only an
// Administrator or CSO of the person's cluster may, which cluster-notebook checks (PersonDetails.canArchive); this route
// requires only a signed-in caller. `name` is the person's name as the page shows it, for the refusal text.
// cluster-notebook #396: also refused when a CSO couldn't end one of the person's roles (as with Remove access).
const FORBIDDEN = "You don't have permission to archive or unarchive this person. Only an Administrator or CSO of their cluster can, and a CSO only someone whose roles they could end.";

async function run(req: NextRequest, send: (individualId: string) => Promise<unknown>): Promise<NextResponse> {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  const body = await req.json().catch(() => null);
  const individualId = body?.individualId;
  if (typeof individualId !== 'string' || !individualId) return NextResponse.json({ error: 'Missing person' }, { status: 400 });
  const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : 'This person';
  try {
    return NextResponse.json({ archive: await send(individualId) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e, { forbidden: FORBIDDEN, name, messages: ARCHIVE_MESSAGES });
  }
}

export const POST = (req: NextRequest) => run(req, archivePerson);
export const DELETE = (req: NextRequest) => run(req, unarchivePerson);
