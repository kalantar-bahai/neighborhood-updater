import { NextResponse, type NextRequest } from 'next/server';
import { addPersonNote, deletePersonNote, getNucleusId, getPersonNotes } from '@/lib/clusterNotebook';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { requireSignedIn, withPermission } from '@/lib/routeAuth';

// Notes on people (Q194). Read as the person's details are: from Home by the person alone (cluster-notebook's answer is
// the check), from a nucleus page by that nucleus. Adding and deleting: cluster-notebook checks canAddNote and the
// note's canDelete.
const NOTE_MESSAGES = { NOT_FOUND: 'Not found.' };

export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  const individualId = req.nextUrl.searchParams.get('individualId');
  const nucleus = req.nextUrl.searchParams.get('nucleus');
  const before = req.nextUrl.searchParams.get('before') || null;
  if (!individualId) return NextResponse.json({ error: 'Missing parameter' }, { status: 400 });
  const read = async (nucleusId: string | null) => {
    const page = await getPersonNotes(individualId, nucleusId, before);
    return page === null ? NextResponse.json({ error: 'Not found' }, { status: 404 }) : NextResponse.json(page);
  };
  if (!nucleus) {
    try {
      return await read(null);
    } catch (e: unknown) {
      return clusterNotebookErrorResponse(e);
    }
  }
  return withPermission(nucleus, 'read', async () => {
    const nucleusId = await getNucleusId(nucleus);
    if (nucleusId === null) return NextResponse.json({ error: 'Nucleus not found.' }, { status: 404 });
    return read(nucleusId);
  });
}

export async function POST(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  const body = await req.json().catch(() => null);
  const individualId = typeof body?.individualId === 'string' ? body.individualId : '';
  const text = typeof body?.text === 'string' ? body.text : '';
  if (!individualId || !text.trim()) return NextResponse.json({ error: 'Missing parameter' }, { status: 400 });
  try {
    // fillAddedNote: the popup after Add person fills in the "Added." note rather than adding a second one.
    return NextResponse.json({ note: await addPersonNote(individualId, text, body?.fillAddedNote === true) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e, { forbidden: "You can't add notes for this person.", messages: NOTE_MESSAGES });
  }
}

export async function DELETE(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  const body = await req.json().catch(() => null);
  const noteId = typeof body?.noteId === 'string' ? body.noteId : '';
  if (!noteId) return NextResponse.json({ error: 'Missing parameter' }, { status: 400 });
  try {
    await deletePersonNote(noteId);
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e, { forbidden: "You can't delete this note.", messages: NOTE_MESSAGES });
  }
}
