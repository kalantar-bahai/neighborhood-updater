import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/adminAccess';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { getAdminPlaces, getUnlinkedActivities, linkActivity, unlinkActivity } from '@/lib/clusterNotebook';

// Admin page, "Activities not linked to a nucleus" (#257). GET ?cluster= lists them (with those an admin linked
// here, which can be unlinked) and the cluster's places for the picker; POST links one, DELETE undoes a link.
// Kept in cluster-notebook only for now.
const bad = (error: string) => NextResponse.json({ error }, { status: 400 });

export async function GET(req: NextRequest) {
  const cluster = req.nextUrl.searchParams.get('cluster') ?? '';
  try {
    const admin = await requireAdmin(cluster);
    if (admin instanceof NextResponse) return admin;
    const clusterId = admin.clusters.find(c => c.name === cluster)?.id;
    if (!clusterId) return bad('Missing cluster');
    const [activities, places] = await Promise.all([getUnlinkedActivities(clusterId), getAdminPlaces(cluster)]);
    return NextResponse.json({ activities, places });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}

async function body(req: NextRequest): Promise<{ cluster: string; activityId: string; nucleusId: string }> {
  const b = await req.json().catch(() => null);
  const text = (v: unknown) => (typeof v === 'string' ? v : '');
  return { cluster: text(b?.cluster), activityId: text(b?.activityId), nucleusId: text(b?.nucleusId) };
}

export async function POST(req: NextRequest) {
  const { cluster, activityId, nucleusId } = await body(req);
  try {
    const admin = await requireAdmin(cluster);
    if (admin instanceof NextResponse) return admin;
    if (!activityId || !nucleusId) return bad('Missing activity or nucleus');
    return NextResponse.json({ activity: await linkActivity(activityId, nucleusId) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}

export async function DELETE(req: NextRequest) {
  const { cluster, activityId } = await body(req);
  try {
    const admin = await requireAdmin(cluster);
    if (admin instanceof NextResponse) return admin;
    if (!activityId) return bad('Missing activity');
    return NextResponse.json({ activity: await unlinkActivity(activityId) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
