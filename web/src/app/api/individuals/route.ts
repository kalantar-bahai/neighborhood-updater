import { NextResponse, type NextRequest } from 'next/server';
import { getPlaceList, searchIndividuals } from '@/lib/clusterNotebook';
import { spaceOwner } from '@/lib/participation';
import { SEARCH_LIMIT, limitResults, toFoundIndividual } from '@/lib/people';
import type { PlacePerson } from '@/lib/placeLists';
import { requireSignedIn, withOwnerPermission } from '@/lib/routeAuth';

// Requires write access -- searching individuals only happens while adding someone to a nucleus
// (people are made with Add person, Q195). The search covers everyone placed in the cluster (owner,
// 2026-11-18) and returns names and place only.
// At a place (#496): that place's own people, for whoever may open it.
export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const owner = spaceOwner(Object.fromEntries(req.nextUrl.searchParams));
  const search = req.nextUrl.searchParams.get('search') || undefined;
  if (!owner) return NextResponse.json({ error: 'Missing nucleus or place' }, { status: 400 });

  return withOwnerPermission(owner, 'write', async () => {
    if ('place' in owner) {
      const list = await getPlaceList({ id: owner.place, kind: 'people', side: 'EVERYONE', registered: 'ALL', search: search ?? '', sort: 'FAMILY_NAME', finished: false, offset: 0 });
      if (!list) return NextResponse.json({ error: 'Not found' }, { status: 404 });
      const found = (list.rows as PlacePerson[]).slice(0, SEARCH_LIMIT);
      return NextResponse.json({
        individuals: found.map(p => ({ id: p.id, name: p.name, place: p.nucleus ?? '', homeNucleus: p.nucleus, ageCategory: p.ageCategory, address: null, inSrp: p.inSrp })),
        more: list.total > found.length,
      });
    }
    const { items, more } = limitResults(await searchIndividuals(owner.nucleus, search, SEARCH_LIMIT + 1));
    return NextResponse.json({
      individuals: items.map(toFoundIndividual),
      more,
    });
  });
}
