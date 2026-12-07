import { NextResponse, type NextRequest } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { canMergePeople, getAdminClusters, getMergePreview } from '@/lib/clusterNotebook';

// Merging two people (Q134, /admin/merge): Administrators only (cluster-notebook's canMergePeople, not requireAdmin, which
// also lets a CSO in). With no one named it gives the clusters to search in; with keep and remove, the merge preview.
// The preview only reads cluster-notebook's database; nothing is sent to SRP.
const FORBIDDEN = 'Only an Administrator can merge people.';

export async function GET(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  const keep = (req.nextUrl.searchParams.get('keep') ?? '').trim();
  const remove = (req.nextUrl.searchParams.get('remove') ?? '').trim();
  try {
    if (!(await canMergePeople())) return NextResponse.json({ error: FORBIDDEN }, { status: 403 });
    if (!keep && !remove) return NextResponse.json({ clusters: await getAdminClusters() });
    if (!keep || !remove) return NextResponse.json({ error: 'Choose both people.' }, { status: 400 });
    return NextResponse.json({ preview: await getMergePreview(keep, remove) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e, { forbidden: FORBIDDEN, messages: { NOT_FOUND: "One of these people wasn't found. Search again." } });
  }
}
