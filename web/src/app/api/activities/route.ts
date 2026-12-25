import { NextResponse, type NextRequest } from 'next/server';
import { getActivity, getActivityList, getPlaceActivityMeta, getStudyItems } from '@/lib/clusterNotebook';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { activityTypeFromParam } from '@kalantar-bahai/activity-ui';
import { requireSignedIn } from '@/lib/routeAuth';

// A nucleus's activities of one kind (#257, read only): ?nucleus=<name>&type=cc|jyg|sc lists them (the group's with
// includeChildren=1, as the page's "Including" switch), &activity=<id> returns one, and &items=1 the kind's grades,
// texts or books in SRP's order (#259). Seeing them follows reading the
// nucleus; cluster-notebook also returns no activity the caller may not see.
const bad = (error: string) => NextResponse.json({ error }, { status: 400 });

export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const params = req.nextUrl.searchParams;
  const nucleus = params.get('nucleus');
  const place = params.get('place');
  if (!nucleus && !place) return bad('Missing nucleus');
  const type = activityTypeFromParam(params.get('type'));
  if (!type) return bad('Unknown activity type');
  const activityId = params.get('activity');
  // A locality's or cluster's page (#538): its activities themselves come a page at a time from /api/place/list;
  // here what waits for SRP and who may add. cluster-notebook answers only for what the caller may see.
  if (!nucleus && place) {
    try {
      if (params.get('items') === '1') return NextResponse.json({ studyItems: await getStudyItems(type.code) });
      if (activityId) {
        const activity = await getActivity(activityId);
        return activity ? NextResponse.json({ activity }) : NextResponse.json({ error: "That activity wasn't found." }, { status: 404 });
      }
      const meta = await getPlaceActivityMeta(place);
      return meta ? NextResponse.json(meta) : NextResponse.json({ error: 'Place not found' }, { status: 404 });
    } catch (e: unknown) {
      return clusterNotebookErrorResponse(e);
    }
  }
  if (!nucleus) return bad('Missing nucleus');
  const includeChildren = params.get('includeChildren') === '1';

  // Signed in is all this app checks (#583, owner Q283 B): cluster-notebook is called as the caller and answers only
  // what they may see; its FORBIDDEN is a 403.
  try {
    if (params.get('items') === '1') return NextResponse.json({ studyItems: await getStudyItems(type.code) });
    if (activityId) {
      const activity = await getActivity(activityId);
      if (!activity) return NextResponse.json({ error: "That activity wasn't found." }, { status: 404 });
      return NextResponse.json({ activity });
    }
    const list = await getActivityList(nucleus, includeChildren);
    if (!list) return NextResponse.json({ error: 'Nucleus not found' }, { status: 404 });
    return NextResponse.json({ nuclei: list.nuclei, activities: list.activities.filter(a => a.activityType === type.code), pendingCreates: list.pendingCreates, createAllowed: list.createAllowed, peopleNotInSrpAllowed: list.peopleNotInSrpAllowed });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
