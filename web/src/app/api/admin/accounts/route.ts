import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/adminAccess';
import { ACCOUNT_MESSAGES, accessErrorResponse, removeAccessReply } from '@/lib/accessRoute';
import { getAccounts } from '@/lib/clusterNotebook';

// Who can sign in, in one cluster (Admin page, Accounts card), and removing a person's access (a removed person is invited again).
export async function GET(req: NextRequest) {
  const cluster = req.nextUrl.searchParams.get('cluster') ?? '';
  try {
    const admin = await requireAdmin(cluster);
    if (admin instanceof NextResponse) return admin;
    if (!cluster) return NextResponse.json({ error: 'Missing cluster' }, { status: 400 });
    return NextResponse.json({ accounts: await getAccounts(cluster) });
  } catch (e: unknown) {
    return accessErrorResponse(e, undefined, ACCOUNT_MESSAGES);
  }
}

export async function DELETE(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const cluster = typeof body.cluster === 'string' ? body.cluster : '';
  try {
    const admin = await requireAdmin(cluster);
    if (admin instanceof NextResponse) return admin;
    if (!cluster || !body.individualId) return NextResponse.json({ error: 'Missing cluster or person' }, { status: 400 });
    return NextResponse.json(await removeAccessReply(String(body.individualId), body.endRoles === true));
  } catch (e: unknown) {
    return accessErrorResponse(e, undefined, ACCOUNT_MESSAGES);
  }
}

