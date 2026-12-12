import { NextResponse, type NextRequest } from 'next/server';
import { searchIndividuals } from '@/lib/clusterNotebook';
import { SEARCH_LIMIT, limitResults, toFoundIndividual } from '@/lib/people';
import { requireSignedIn, withPermission } from '@/lib/routeAuth';

// Requires write access -- searching individuals only happens while adding someone to a nucleus
// (people are made with Add person, Q195). The search covers everyone placed in the cluster (owner,
// 2026-11-18) and returns names and place only.
export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const nucleus = req.nextUrl.searchParams.get('nucleus');
  const search = req.nextUrl.searchParams.get('search') || undefined;
  if (!nucleus) return NextResponse.json({ error: 'Missing nucleus' }, { status: 400 });

  return withPermission(nucleus, 'write', async () => {
    const { items, more } = limitResults(await searchIndividuals(nucleus, search, SEARCH_LIMIT + 1));
    return NextResponse.json({
      individuals: items.map(toFoundIndividual),
      more,
    });
  });
}
