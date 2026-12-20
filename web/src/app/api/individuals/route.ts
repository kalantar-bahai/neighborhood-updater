import { NextResponse, type NextRequest } from 'next/server';
import { searchIndividuals } from '@/lib/clusterNotebook';
import { SEARCH_LIMIT, limitResults, toFoundIndividual } from '@/lib/people';
import { spaceOwner } from '@/lib/participation';
import { requireSignedIn, withOwnerPermission } from '@/lib/routeAuth';

// Requires write access -- searching individuals only happens while adding someone to a nucleus
// (people are made with Add person, Q195). The search covers everyone placed in the cluster (owner,
// 2026-11-18) and returns names and place only.
// At a place (#496) it covers the place's cluster too, for whoever may record gatherings there (owner, Q236):
// cluster-notebook's rule.
export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const owner = spaceOwner(Object.fromEntries(req.nextUrl.searchParams));
  const search = req.nextUrl.searchParams.get('search') || undefined;
  if (!owner) return NextResponse.json({ error: 'Missing nucleus or place' }, { status: 400 });

  return withOwnerPermission(owner, 'write', async () => {
    const { items, more } = limitResults(await searchIndividuals('nucleus' in owner ? owner.nucleus : owner, search, SEARCH_LIMIT + 1));
    return NextResponse.json({
      individuals: items.map(toFoundIndividual),
      more,
    });
  });
}
