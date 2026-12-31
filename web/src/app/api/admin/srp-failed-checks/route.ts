import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/adminAccess';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { getSrpFailedChecks } from '@/lib/clusterNotebook';

// People whose latest SRP check failed (Admin page, "People we couldn't read from SRP", #684, Q310): for Administrators
// and the cluster's CSOs, as "SRP records that couldn't be read".
export async function GET(req: NextRequest) {
  const cluster = req.nextUrl.searchParams.get('cluster') ?? '';
  try {
    const admin = await requireAdmin(cluster);
    if (admin instanceof NextResponse) return admin;
    return NextResponse.json({ people: await getSrpFailedChecks(cluster) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
