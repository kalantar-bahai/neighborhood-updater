import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/adminAccess';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { ACCOUNT_STATES, INVITATION_STATES, adminPeopleList, type AccountState, type AdminPeopleListFilters, type InvitationState } from '@/lib/clusterNotebook';

// Admin → Roles: a page of the cluster's people with their roles, filtered by role, place and name (owner, 2026-12-12;
// cluster-notebook adminPeopleList). The same rights as the Admin person search.
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const cluster = q.get('cluster') ?? '';
  try {
    const admin = await requireAdmin(cluster);
    if (admin instanceof NextResponse) return admin;
    const f: AdminPeopleListFilters = {};
    const search = (q.get('search') ?? '').trim();
    if (search) f.search = search;
    if (q.get('role')) f.role = q.get('role')!;
    if (q.get('noRole') === '1') f.noRole = true;
    if (q.get('placeId')) f.placeId = q.get('placeId')!;
    if (q.get('after')) f.after = q.get('after')!;
    // People with a role, an account or an invitation; and one account state.
    if (q.get('involved') === '1') f.involved = true;
    const state = q.get('accountState');
    if (state && (ACCOUNT_STATES as readonly string[]).includes(state)) f.accountState = state as AccountState;
    // #673 (cn #810): holds any role that grants access; one invitation state.
    if (q.get('anyAccessRole') === '1') f.anyAccessRole = true;
    const inv = q.get('invitationState');
    if (inv && (INVITATION_STATES as readonly string[]).includes(inv)) f.invitationState = inv as InvitationState;
    const limit = Number(q.get('limit'));
    if (Number.isInteger(limit) && limit >= 1) f.limit = Math.min(limit, 200);
    return NextResponse.json(await adminPeopleList(cluster, f));
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
