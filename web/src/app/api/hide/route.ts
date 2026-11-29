import { NextResponse, type NextRequest } from 'next/server';
import { hideIndividual, unhideIndividual } from '@/lib/clusterNotebook';
import { toPersonRow } from '@/lib/people';
import { requireSignedIn, withPermission } from '@/lib/routeAuth';

// Hide or unhide one person at a nucleus (People card). Hidden people stay in cluster-notebook but
// drop out of the nucleus's counts and lists. Requires edit access to the nucleus; cluster-notebook
// answers NOT_AT_NUCLEUS (mapped to 409) when the person is not at this nucleus.
export async function POST(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const { nucleus, individualId, hidden, reason } = await req.json();
  if (!nucleus) return NextResponse.json({ error: 'Missing nucleus' }, { status: 400 });
  if (!individualId || typeof hidden !== 'boolean') {
    return NextResponse.json({ error: 'Missing person or hidden' }, { status: 400 });
  }

  return withPermission(nucleus, 'write', async () => {
    const trimmed = typeof reason === 'string' ? reason.trim() : '';
    const person = hidden
      ? await hideIndividual(String(individualId), String(nucleus), trimmed || null)
      : await unhideIndividual(String(individualId), String(nucleus));
    if (!person) return NextResponse.json({ error: 'Person not found' }, { status: 404 });
    return NextResponse.json({ person: toPersonRow(person) });
  });
}
