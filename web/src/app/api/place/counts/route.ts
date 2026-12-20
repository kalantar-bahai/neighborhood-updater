import { NextResponse, type NextRequest } from 'next/server';
import { getPlaceCounts } from '@/lib/clusterNotebook';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { requireSignedIn } from '@/lib/routeAuth';

// A place's counts (#494), apart from its page: they take longer. Who may see them is cluster-notebook's rule, as
// for the page itself.
export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const id = req.nextUrl.searchParams.get('id')?.trim();
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });
  try {
    const counts = await getPlaceCounts(id);
    if (!counts) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json({ counts });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
