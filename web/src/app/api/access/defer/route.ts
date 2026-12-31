import { NextResponse, type NextRequest } from 'next/server';
import { setInvitationDeferred } from '@/lib/clusterNotebook';
import { accessErrorResponse } from '@/lib/accessRoute';
import { requireSignedIn } from '@/lib/routeAuth';

// Defer (or clear) a person's invitation (#673, Q314; cn #810). cluster-notebook decides who may: the same callers as
// may read their access. Refused with ALREADY_HAS_ACCESS or INVITATION_PENDING (worded by accessErrorResponse).
export async function POST(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  const body = await req.json().catch(() => ({}));
  const { cluster, individualId, deferred } = body as { cluster?: unknown; individualId?: unknown; deferred?: unknown };
  if (typeof cluster !== 'string' || !cluster || typeof individualId !== 'string' || !individualId || typeof deferred !== 'boolean') {
    return NextResponse.json({ error: 'Missing person, cluster or deferred' }, { status: 400 });
  }
  try {
    return NextResponse.json({ deferral: await setInvitationDeferred(individualId, cluster, deferred) });
  } catch (e: unknown) {
    return accessErrorResponse(e, individualId);
  }
}
