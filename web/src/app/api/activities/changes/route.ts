import { NextResponse, type NextRequest } from 'next/server';
import {
  addActivityPerson, cancelActivityChange, completeStudyItem, correctCompletedItem, createActivity, dismissActivityChange,
  getNucleusGroup, getPlace, removeActivityPerson, suspendActivity,
} from '@/lib/clusterNotebook';
import { parseActivityChange, type ActivityChangeBody } from '@kalantar-bahai/activity-ui';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { requireSignedIn, withPermission } from '@/lib/routeAuth';

// One guided change to an activity (#259), queued by cluster-notebook and sent to SRP. From a nucleus's page it needs edit
// access to the nucleus (Q60), from a place's page the place's canEditActivities (#538); cluster-notebook checks the
// activity's own nucleus too. Returns the queued ActivityChange.
export async function POST(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const parsed = parseActivityChange(await req.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const b = parsed.value;

  // On a locality's or cluster's page (#538): whoever may change its activities (Administrators and CSOs, by
  // cluster-notebook's flag); cluster-notebook checks each activity too. A create is at the locality.
  if ('place' in b) {
    try {
      const place = await getPlace(b.place);
      if (!place) return NextResponse.json({ error: 'Place not found' }, { status: 404 });
      if (!place.canEditActivities) return NextResponse.json({ error: "You don't have permission to make this change." }, { status: 403 });
      const change = b.action === 'create'
        ? await createActivity({ activityType: b.activityType, placeId: b.locality ?? b.place, startDate: b.startDate, studyItem: b.studyItem, facilitators: b.facilitators, participants: b.participants })
        : await activityChange(b);
      return NextResponse.json({ change });
    } catch (e: unknown) {
      return clusterNotebookErrorResponse(e);
    }
  }
  const nucleus = b.nucleus;
  return withPermission(nucleus, 'write', async () => {
    const change = await (async () => {
      if (b.action !== 'create') return activityChange(b);
      // The nucleus the permission was checked on, by the id cluster-notebook gives it.
      const group = await getNucleusGroup(nucleus, false, {});
      const nucleusId = group?.nuclei.find(n => n.name === nucleus)?.id;
      if (!nucleusId) return null;
      return createActivity({ activityType: b.activityType, nucleusId, startDate: b.startDate, studyItem: b.studyItem, facilitators: b.facilitators, participants: b.participants });
    })();
    if (!change) return NextResponse.json({ error: 'Nucleus not found' }, { status: 404 });
    return NextResponse.json({ change });
  });
}

// Every change but a create, whoever's page it comes from.
function activityChange(b: Exclude<ActivityChangeBody, { action: 'create' }>) {
  switch (b.action) {
    case 'add': return addActivityPerson(b.activityId, b.individualId, b.role);
    case 'remove': return removeActivityPerson(b.activityId, b.individualId, b.role);
    case 'complete': return completeStudyItem(b.activityId, { endDate: b.endDate, marks: b.marks, addedBefore: b.addedBefore, next: b.next });
    case 'suspend': return suspendActivity(b.activityId, b.endDate);
    case 'correct': return correctCompletedItem({ activityId: b.activityId, studyItem: b.studyItem, itemStartDate: b.itemStartDate, individualId: b.individualId, completed: b.completed });
    case 'cancel': return cancelActivityChange(b.changeId);
    case 'dismiss': return dismissActivityChange(b.changeId);
  }
}
