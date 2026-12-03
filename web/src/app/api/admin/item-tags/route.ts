import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/adminAccess';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { getItemTagsToFix } from '@/lib/clusterNotebook';

// SRP comment tags no item reads, for one cluster (Admin page, Items card, #278). The list names people, so it is
// never logged here and browsers are told not to keep it.
export async function GET(req: NextRequest) {
  const cluster = req.nextUrl.searchParams.get('cluster') ?? '';
  try {
    const admin = await requireAdmin(cluster);
    if (admin instanceof NextResponse) return admin;
    return NextResponse.json({ tags: await getItemTagsToFix(cluster) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
