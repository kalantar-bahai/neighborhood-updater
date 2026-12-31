import { NextResponse, type NextRequest } from 'next/server';
import { getPersonAccess } from '@/lib/clusterNotebook';
import { accessErrorResponse } from '@/lib/accessRoute';
import { requireSignedIn } from '@/lib/routeAuth';

// One person's account and invitation in a cluster, for the invite step after a role is given (#673, Q314; cn #810).
// Signed in is all this app checks: cluster-notebook answers null for anyone who may not read it (no email ever).
export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  const individualId = req.nextUrl.searchParams.get('individualId') ?? '';
  const cluster = req.nextUrl.searchParams.get('cluster') ?? '';
  if (!individualId || !cluster) return NextResponse.json({ error: 'Missing person or cluster' }, { status: 400 });
  try {
    return NextResponse.json({ access: await getPersonAccess(individualId, cluster) });
  } catch (e: unknown) {
    return accessErrorResponse(e);
  }
}
