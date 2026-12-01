import { NextResponse, type NextRequest } from 'next/server';
import { searchAddresses } from '@/lib/clusterNotebook';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { requireSignedIn } from '@/lib/routeAuth';

// Home's address matches (#203): which nucleus an address is in. Agreed with cluster-notebook 2026-12-01: open to
// any signed-in user, matching only addresses of people they may edit, so there is no permission check here.
const LIMIT = 20;

export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const cluster = req.nextUrl.searchParams.get('cluster');
  const search = (req.nextUrl.searchParams.get('search') ?? '').trim();
  if (!cluster) return NextResponse.json({ error: 'Missing cluster' }, { status: 400 });
  if (search.length < 2) return NextResponse.json({ hits: [] });

  try {
    return NextResponse.json({ hits: await searchAddresses(cluster, search, LIMIT) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
