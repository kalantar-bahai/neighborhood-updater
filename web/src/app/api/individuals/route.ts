import { NextResponse, type NextRequest } from 'next/server';
import { searchIndividuals } from '@/lib/clusterNotebook';
import { SEARCH_LIMIT, limitResults, toFoundIndividual } from '@/lib/people';
import { spaceOwner } from '@/lib/participation';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { requireSignedIn } from '@/lib/routeAuth';

// Searching individuals happens while adding someone to a nucleus, a place or an activity
// (people are made with Add person, Q195). The search covers everyone placed in the cluster (owner,
// 2026-11-18) and returns names and place only.
// At a place (#496) it covers the place's cluster too, for whoever may record gatherings there (owner, Q236):
// cluster-notebook's rule.
export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const owner = spaceOwner(Object.fromEntries(req.nextUrl.searchParams));
  const search = req.nextUrl.searchParams.get('search') || undefined;
  // The activity screens' search (#593, cluster-notebook #639): age group for whom they may put on a circle.
  const forCircle = req.nextUrl.searchParams.get('forCircle') === '1';
  if (!owner) return NextResponse.json({ error: 'Missing nucleus or place' }, { status: 400 });

  // Signed in is all this app checks (#583, owner Q283 B): cluster-notebook is called as the caller and answers only
  // whom they may find; its FORBIDDEN is a 403.
  try {
    const { items, more } = limitResults(await searchIndividuals('nucleus' in owner ? owner.nucleus : owner, search, SEARCH_LIMIT + 1, { forCircle }));
    return NextResponse.json({
      individuals: items.map(toFoundIndividual),
      more,
    });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
