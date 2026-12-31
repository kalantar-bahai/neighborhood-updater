import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/adminAccess';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { getSrpDataWarnings } from '@/lib/clusterNotebook';

// SRP data to check (Admin page, #684 list 2, Q310): odd values on SRP records, for Administrators and the
// cluster's CSOs, as "People we couldn't read from SRP".
export async function GET(req: NextRequest) {
  const cluster = req.nextUrl.searchParams.get('cluster') ?? '';
  try {
    const admin = await requireAdmin(cluster);
    if (admin instanceof NextResponse) return admin;
    return NextResponse.json({ warnings: await getSrpDataWarnings(cluster) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
