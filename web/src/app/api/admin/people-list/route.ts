import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/adminAccess';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { adminPeopleList, type AdminPeopleListFilters } from '@/lib/clusterNotebook';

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
    const limit = Number(q.get('limit'));
    if (Number.isInteger(limit) && limit >= 1) f.limit = Math.min(limit, 200);
    return NextResponse.json(await adminPeopleList(cluster, f));
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
