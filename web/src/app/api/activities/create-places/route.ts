import { NextResponse, type NextRequest } from 'next/server';
import { getCreatePlaces } from '@/lib/clusterNotebook';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { requireSignedIn } from '@/lib/routeAuth';

// Where a new activity may be started, from a link that names several places (#570): ?nucleus=<name> and ?place=<id>,
// each repeated, at most 20 in all. Only those cluster-notebook says this caller may start one in come back (it answers
// nothing for a nucleus or place the caller may not see), so no permission is checked here first.
const MAX = 20;

export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  const params = req.nextUrl.searchParams;
  const nuclei = params.getAll('nucleus').map(s => s.trim()).filter(Boolean).slice(0, MAX);
  const places = params.getAll('place').map(s => s.trim()).filter(Boolean).slice(0, MAX - nuclei.length);
  try {
    return NextResponse.json({ places: await getCreatePlaces(nuclei, places) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
