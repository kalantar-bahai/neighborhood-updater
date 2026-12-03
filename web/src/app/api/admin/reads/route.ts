import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/adminAccess';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { getLastReads } from '@/lib/clusterNotebook';

// How current our copy of SRP is for one cluster's localities (Admin page, "SRP reads" card, #264).
export async function GET(req: NextRequest) {
  const cluster = req.nextUrl.searchParams.get('cluster') ?? '';
  try {
    const admin = await requireAdmin(cluster);
    if (admin instanceof NextResponse) return admin;
    return NextResponse.json({ reads: (await getLastReads()).filter(r => r.cluster === cluster) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
