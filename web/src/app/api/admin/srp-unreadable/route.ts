import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/adminAccess';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { getSrpUnreadableRecords } from '@/lib/clusterNotebook';

// People whose latest SRP check set records aside (Admin page, "SRP records that couldn't be read", #613): for
// Administrators and the cluster's CSOs.
export async function GET(req: NextRequest) {
  const cluster = req.nextUrl.searchParams.get('cluster') ?? '';
  try {
    const admin = await requireAdmin(cluster);
    if (admin instanceof NextResponse) return admin;
    return NextResponse.json({ people: await getSrpUnreadableRecords(cluster) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
