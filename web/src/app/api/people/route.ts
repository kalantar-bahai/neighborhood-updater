import { NextResponse, type NextRequest } from 'next/server';
import { getAddressBook, getMoveContext, getNucleusGroup, getNucleusPeople, type NucleusPerson, type NucleusRef } from '@/lib/clusterNotebook';
import { editableRoles, moveTargets, toPersonRow } from '@/lib/people';
import { requireSignedIn, withPermission } from '@/lib/routeAuth';

// Everyone connected to a nucleus, for the People card. Readable by anyone who can read the
// nucleus (owner, 2026-11-18): names, roles, residency, place and move state only. includeChildren=1 (a parent page,
// #189) reads the nucleus with its child neighbourhoods; each row says which nucleus it belongs to.
export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const nucleus = req.nextUrl.searchParams.get('nucleus');
  if (!nucleus) return NextResponse.json({ error: 'Missing nucleus' }, { status: 400 });

  return withPermission(nucleus, 'read', async (permissions) => {
    const withChildren = req.nextUrl.searchParams.get('includeChildren') === '1';
    const [people, ctx, book] = await Promise.all([
      withChildren
        ? getNucleusGroup(nucleus, true, { people: true }).then(g => g?.people ?? null)
        : getNucleusPeople(nucleus),
      getMoveContext(nucleus),
      // Address suggestions and grouping (stage 4a), from the same people.
      getAddressBook(nucleus, withChildren),
    ]);
    if (people === null || ctx === null) return NextResponse.json({ error: 'Nucleus not found' }, { status: 404 });
    const rows = (people as (NucleusPerson & { nucleus?: NucleusRef })[]).map(p => ({ ...toPersonRow(p), nucleus: p.nucleus?.name ?? nucleus }));
    // move: where moving in and out go (phase 2). editableRoles: lets the card ask about someone's
    // roles here when they move away from this nucleus via another nucleus's "+ Add".
    return NextResponse.json({
      people: rows, move: moveTargets(ctx), editableRoles: editableRoles(permissions, rows),
      addressBook: book ?? { streets: [], buildings: [] },
    });
  });
}
