import { NextResponse, type NextRequest } from 'next/server';
import {
  addActivityPerson, cancelActivityChange, completeStudyItem, correctCompletedItem, createActivity, deleteActivity, dismissActivityChange,
  getNucleusGroup, removeActivityPerson, suspendActivity,
} from '@/lib/clusterNotebook';
import { parseActivityChange, type ActivityChangeBody } from '@kalantar-bahai/activity-ui';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { requireSignedIn } from '@/lib/routeAuth';

// One guided change to an activity (#259), queued by cluster-notebook and sent to SRP. Returns the queued ActivityChange.
// Signed in is all this app checks (#583, owner Q283 B): cluster-notebook is called as the caller and decides each change
// and create, from a nucleus's page or a place's; its FORBIDDEN is a 403.
// Confirmed with cluster-notebook 2026-12-29 (#763): a delete's own refusals, beside FORBIDDEN, CHANGE_PENDING and
// NOT_YET_AVAILABLE (cluster-notebook's words).
const DELETE_REFUSALS = {
  PART_OF_MERGE: 'This activity is part of a merge. Finish or stop the merge under Merge people on the Admin page first.',
  ALREADY_ASKED: 'Its delete has already been asked for.',
};

export async function POST(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const raw: unknown = await req.json().catch(() => null);
  // Deleting an activity (#637): cluster-notebook decides who may (canDelete) and words nothing; we word its refusals.
  if (raw && typeof raw === 'object' && (raw as { action?: unknown }).action === 'delete') {
    const activityId = (raw as { activityId?: unknown }).activityId;
    if (typeof activityId !== 'string' || !activityId.trim()) return NextResponse.json({ error: 'activityId is required' }, { status: 400 });
    try {
      return NextResponse.json({ change: await deleteActivity(activityId) });
    } catch (e: unknown) {
      return clusterNotebookErrorResponse(e, { messages: DELETE_REFUSALS });
    }
  }
  const parsed = parseActivityChange(raw);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const b = parsed.value;

  try {
    // On a locality's or cluster's page (#538) a create is at the locality.
    if ('place' in b) {
      const change = b.action === 'create'
        ? await createActivity({ activityType: b.activityType, placeId: b.locality ?? b.place, startDate: b.startDate, studyItem: b.studyItem, facilitators: b.facilitators, participants: b.participants })
        : await activityChange(b);
      return NextResponse.json({ change });
    }
    const nucleus = b.nucleus;
    const change = await (async () => {
      if (b.action !== 'create') return activityChange(b);
      // The named nucleus, by the id cluster-notebook gives it, never one from the request.
      const group = await getNucleusGroup(nucleus, false, {});
      const nucleusId = group?.nuclei.find(n => n.name === nucleus)?.id;
      if (!nucleusId) return null;
      return createActivity({ activityType: b.activityType, nucleusId, startDate: b.startDate, studyItem: b.studyItem, facilitators: b.facilitators, participants: b.participants });
    })();
    if (!change) return NextResponse.json({ error: 'Nucleus not found' }, { status: 404 });
    return NextResponse.json({ change });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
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
