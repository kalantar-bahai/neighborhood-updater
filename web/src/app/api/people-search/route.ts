import { NextResponse, type NextRequest } from 'next/server';
import { findPeople } from '@/lib/clusterNotebook';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { PEOPLE_FIRST, PEOPLE_MORE } from '@/lib/personSearch';
import { requireSignedIn } from '@/lib/routeAuth';

// Home's person search (#220). Confirmed with cluster-notebook 2026-12-02: open to any signed-in user, answering only
// with people the caller may open, so there is no permission check here.
export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const search = (req.nextUrl.searchParams.get('search') ?? '').trim();
  if (search.length < 2) return NextResponse.json({ people: [], more: false });
  const asked = Number(req.nextUrl.searchParams.get('limit'));
  const limit = Number.isInteger(asked) && asked >= 1 ? Math.min(asked, PEOPLE_MORE) : PEOPLE_FIRST;

  try {
    return NextResponse.json(await findPeople(search, limit));
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
