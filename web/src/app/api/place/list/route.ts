import { NextResponse, type NextRequest } from 'next/server';
import { getPlaceList } from '@/lib/clusterNotebook';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { listParams } from '@/lib/placeLists';
import { requireSignedIn } from '@/lib/routeAuth';

// One page of a place's people, families or activities (#495). Who may see them is cluster-notebook's rule, as for the
// page itself.
export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const params = listParams(req.nextUrl.searchParams);
  if (!params) return NextResponse.json({ error: 'Missing place or list' }, { status: 400 });
  try {
    const list = await getPlaceList(params);
    if (!list) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json(list);
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
