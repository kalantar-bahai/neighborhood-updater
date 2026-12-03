import { NextResponse, type NextRequest } from 'next/server';
import { getActivity, getActivityList, getStudyItems } from '@/lib/clusterNotebook';
import { activityTypeFromParam } from '@/lib/activityView';
import { requireSignedIn, withPermission } from '@/lib/routeAuth';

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
  if (!nucleus) return bad('Missing nucleus');
  const type = activityTypeFromParam(params.get('type'));
  if (!type) return bad('Unknown activity type');
  const activityId = params.get('activity');
  const includeChildren = params.get('includeChildren') === '1';

  return withPermission(nucleus, 'read', async () => {
    if (params.get('items') === '1') return NextResponse.json({ studyItems: await getStudyItems(type.code) });
    if (activityId) {
      const activity = await getActivity(activityId);
      if (!activity) return NextResponse.json({ error: "That activity wasn't found." }, { status: 404 });
      return NextResponse.json({ activity });
    }
    const list = await getActivityList(nucleus, includeChildren);
    if (!list) return NextResponse.json({ error: 'Nucleus not found' }, { status: 404 });
    return NextResponse.json({ nuclei: list.nuclei, activities: list.activities.filter(a => a.activityType === type.code), pendingCreates: list.pendingCreates, createAllowed: list.createAllowed, peopleNotInSrpAllowed: list.peopleNotInSrpAllowed });
  });
}
