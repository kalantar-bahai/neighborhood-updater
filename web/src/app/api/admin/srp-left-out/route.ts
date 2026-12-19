import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/adminAccess';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { getSrpLeftOut } from '@/lib/clusterNotebook';

// The records reads of SRP left out that are still open (Admin page, "Left out of SRP reads" card, #488).
export async function GET(req: NextRequest) {
  const cluster = req.nextUrl.searchParams.get('cluster') ?? '';
  try {
    const admin = await requireAdmin(cluster);
    if (admin instanceof NextResponse) return admin;
    return NextResponse.json({ records: await getSrpLeftOut(cluster) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
