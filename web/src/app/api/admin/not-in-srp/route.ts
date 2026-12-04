import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/adminAccess';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { deletePerson, getPeopleNotInSrp } from '@/lib/clusterNotebook';
import { DELETE_PERSON_MESSAGES } from '@/lib/admin';

// People placed in one cluster who have no SRP link (Admin page, People not in SRP card).
export async function GET(req: NextRequest) {
  const cluster = req.nextUrl.searchParams.get('cluster') ?? '';
  try {
    const admin = await requireAdmin(cluster);
    if (admin instanceof NextResponse) return admin;
    if (!cluster) return NextResponse.json({ error: 'Missing cluster' }, { status: 400 });
    return NextResponse.json({ people: await getPeopleNotInSrp(cluster) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}

// Delete someone SRP will never have (#290). The card offers it only when deleteRefusal is null; cluster-notebook
// checks again, so a refusal here (e.g. just added to a roster) is worded like the row's reason.
export async function DELETE(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const cluster = typeof body.cluster === 'string' ? body.cluster : '';
  try {
    const admin = await requireAdmin(cluster);
    if (admin instanceof NextResponse) return admin;
    if (!cluster || !body.individualId) return NextResponse.json({ error: 'Missing cluster or person' }, { status: 400 });
    return NextResponse.json({ deleted: await deletePerson(String(body.individualId)) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e, { forbidden: "You don't have permission to delete this person.", messages: DELETE_PERSON_MESSAGES });
  }
}
