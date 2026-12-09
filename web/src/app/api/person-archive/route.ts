import { NextResponse, type NextRequest } from 'next/server';
import { archivePerson, setHouseholdContact, unarchivePerson } from '@/lib/clusterNotebook';
import { requireSignedIn } from '@/lib/routeAuth';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { ARCHIVE_MESSAGES } from '@/lib/archive';

// Archive (POST) or unarchive (DELETE) a person (owner's Q172), from the Admin page or the person page. Only an
// Administrator or CSO of the person's cluster may, which cluster-notebook checks (PersonDetails.canArchive); this route
// requires only a signed-in caller. `name` is the person's name as the page shows it, for the refusal text.
// cluster-notebook #396: also refused when a CSO couldn't end one of the person's roles (as with Remove access).
const FORBIDDEN = "You don't have permission to archive or unarchive this person. Only an Administrator or CSO of their cluster can, and a CSO only someone whose roles they could end.";

// newContact (archive only): when the person is their family's contact, the member to make contact first
// (CONTACT_MUST_STAY). Confirmed with cluster-notebook 2026-12-08: setHouseholdContact allows an Administrator, and a
// CSO of the person's cluster, also for someone with no nucleus. A refusal there stops before archiving.
type NewContact = { householdId: string; individualId: string };
const isId = (v: unknown): v is string => typeof v === 'string' && v !== '';

async function run(req: NextRequest, archive: boolean): Promise<NextResponse> {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  const body = await req.json().catch(() => null);
  const individualId = body?.individualId;
  if (!isId(individualId)) return NextResponse.json({ error: 'Missing person' }, { status: 400 });
  let newContact: NewContact | null = null;
  if (archive && body.newContact != null) {
    const c = body.newContact;
    if (!isId(c?.householdId) || !isId(c?.individualId)) return NextResponse.json({ error: 'Wrong new contact' }, { status: 400 });
    newContact = { householdId: c.householdId, individualId: c.individualId };
  }
  const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : 'This person';
  try {
    if (newContact) await setHouseholdContact(newContact.householdId, newContact.individualId);
    return NextResponse.json({ archive: await (archive ? archivePerson : unarchivePerson)(individualId) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e, { forbidden: FORBIDDEN, name, messages: ARCHIVE_MESSAGES });
  }
}

export const POST = (req: NextRequest) => run(req, true);
export const DELETE = (req: NextRequest) => run(req, false);
