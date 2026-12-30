import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/adminAccess';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { canMergePeople, getMe, getSrpSearchBudget, type SrpSearchBudget } from '@/lib/clusterNotebook';

// The clusters the caller administers (Administrator: all; CSO: theirs). 403 when there are none.
// canMergePeople shows the Merge people button (Administrators only); a failed check hides it.
// srpSearches: today's SRP searches (#657); null before the worker's first login, and when the read fails.
// `me` lets the Roles card spot the caller's own row; a failed lookup gives null rather than breaking the page.
export async function GET() {
  try {
    const admin = await requireAdmin();
    if (admin instanceof NextResponse) return admin;
    let me: { id: string } | null = null;
    try {
      const person = await getMe();
      me = person ? { id: person.id } : null;
    } catch (e) {
      console.error('me lookup failed; the Roles card cannot spot their own row', e);
    }
    let canMerge = false;
    try {
      canMerge = await canMergePeople();
    } catch (e) {
      console.error('canMergePeople failed; the Merge people button is hidden', e);
    }
    let srpSearches: SrpSearchBudget | null = null;
    try {
      srpSearches = await getSrpSearchBudget();
    } catch (e) {
      console.error('srpSearchBudget failed; the SRP searches line is hidden', e);
    }
    return NextResponse.json({ clusters: admin.clusters, me, canMergePeople: canMerge, srpSearches });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
