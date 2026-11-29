import { NextResponse, type NextRequest } from 'next/server';
import { searchIndividuals, createIndividual, individualDisplayName } from '@/lib/clusterNotebook';
import { SEARCH_LIMIT, limitResults, toFoundIndividual } from '@/lib/people';
import { requireSignedIn, withPermission } from '@/lib/routeAuth';

// Both routes require write access -- searching/creating individuals only happens while
// adding someone to a nucleus. The search covers everyone placed in the cluster (owner,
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

export async function POST(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const { nucleus, name } = await req.json();
  if (!nucleus) return NextResponse.json({ error: 'Missing nucleus' }, { status: 400 });
  if (!name || !String(name).trim()) return NextResponse.json({ error: 'Missing name' }, { status: 400 });

  return withPermission(nucleus, 'write', async () => {
    const individual = await createIndividual(String(name).trim(), nucleus);
    return NextResponse.json({ id: individual.id, name: individualDisplayName(individual) });
  });
}
