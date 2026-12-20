import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/adminAccess';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { getPossibleDuplicates } from '@/lib/clusterNotebook';

// People added here who may be the same as someone SRP gave us (Admin page, "Possible duplicates" card, #498).
export async function GET(req: NextRequest) {
  const cluster = req.nextUrl.searchParams.get('cluster') ?? '';
  try {
    const admin = await requireAdmin(cluster);
    if (admin instanceof NextResponse) return admin;
    return NextResponse.json({ pairs: await getPossibleDuplicates(cluster) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
