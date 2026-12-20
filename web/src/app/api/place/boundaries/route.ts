import { NextResponse, type NextRequest } from 'next/server';
import { getPlaceBoundaries } from '@/lib/clusterNotebook';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { requireSignedIn } from '@/lib/routeAuth';

// The shapes of a place's nuclei, for its map card (#497). Read only when that card opens: for a whole cluster they are
// about 370 KB. Who may see them is cluster-notebook's rule, as for the page itself.
export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const id = req.nextUrl.searchParams.get('id')?.trim();
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });
  try {
    const boundaries = await getPlaceBoundaries(id);
    if (!boundaries) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json({ boundaries });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
