import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/adminAccess';
import { accessErrorResponse } from '@/lib/accessRoute';
import { requireSignedIn } from '@/lib/routeAuth';
import { validateInvite } from '@/lib/admin';
import { getInvitations, getNucleusId, inviteIndividual, resendInvitation, revokeInvitation } from '@/lib/clusterNotebook';

// Invitations in one cluster: list (Admin → Roles, Administrators only), invite, and resend/cancel. The login email
// only ever appears on these rows; cluster-notebook owns the invitation end to end. Invite, resend and cancel are open
// to anyone signed in (#673, Q314; cn #810): a non-admin must name a role and place they could give, and may resend or
// cancel their own invitations; cluster-notebook decides, and its FORBIDDEN is a 403.
export async function GET(req: NextRequest) {
  const cluster = req.nextUrl.searchParams.get('cluster') ?? '';
  try {
    const admin = await requireAdmin(cluster);
    if (admin instanceof NextResponse) return admin;
    if (!cluster) return NextResponse.json({ error: 'Missing cluster' }, { status: 400 });
    return NextResponse.json({ invitations: await getInvitations(cluster) });
  } catch (e: unknown) {
    return accessErrorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const cluster = typeof body.cluster === 'string' ? body.cluster : '';
  try {
    const signedOut = await requireSignedIn();
    if (signedOut) return signedOut;
    if (!cluster) return NextResponse.json({ error: 'Missing cluster' }, { status: 400 });
    // The invite step on a nucleus page names the nucleus, not its id (#673).
    if (!body.entityId && typeof body.nucleus === 'string' && body.nucleus) body.entityId = (await getNucleusId(body.nucleus)) ?? undefined;
    const input = validateInvite(body);
    if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });
    return NextResponse.json({ invitation: await inviteIndividual(input.value) });
  } catch (e: unknown) {
    return accessErrorResponse(e, typeof body.individualId === 'string' ? body.individualId : undefined);
  }
}

export async function PATCH(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const cluster = typeof body.cluster === 'string' ? body.cluster : '';
  try {
    const signedOut = await requireSignedIn();
    if (signedOut) return signedOut;
    if (!cluster || !body.id) return NextResponse.json({ error: 'Missing cluster or invitation' }, { status: 400 });
    if (body.action !== 'resend' && body.action !== 'cancel') {
      return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
    }
    const id = String(body.id);
    const invitation = body.action === 'resend' ? await resendInvitation(id) : await revokeInvitation(id);
    return NextResponse.json({ invitation });
  } catch (e: unknown) {
    return accessErrorResponse(e);
  }
}
