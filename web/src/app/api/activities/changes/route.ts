import { NextResponse, type NextRequest } from 'next/server';
import {
  addActivityPerson, cancelActivityChange, completeStudyItem, correctCompletedItem, createActivity, dismissActivityChange,
  getNucleusGroup, removeActivityPerson, suspendActivity,
} from '@/lib/clusterNotebook';
import { parseActivityChange } from '@/lib/activityChangeBody';
import { requireSignedIn, withPermission } from '@/lib/routeAuth';

// One guided change to an activity (#259), queued by cluster-notebook and sent to SRP. Needs edit access to the
// nucleus (Q60); cluster-notebook checks the activity's own nucleus too. Returns the queued ActivityChange.
export async function POST(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const parsed = parseActivityChange(await req.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const b = parsed.value;

  return withPermission(b.nucleus, 'write', async () => {
    const change = await (async () => {
      switch (b.action) {
        case 'add': return addActivityPerson(b.activityId, b.individualId, b.role);
        case 'remove': return removeActivityPerson(b.activityId, b.individualId, b.role);
        case 'complete': return completeStudyItem(b.activityId, { endDate: b.endDate, marks: b.marks, addedBefore: b.addedBefore, next: b.next });
        case 'suspend': return suspendActivity(b.activityId, b.endDate);
        case 'correct': return correctCompletedItem({ activityId: b.activityId, studyItem: b.studyItem, itemStartDate: b.itemStartDate, individualId: b.individualId, completed: b.completed });
        case 'cancel': return cancelActivityChange(b.changeId);
        case 'dismiss': return dismissActivityChange(b.changeId);
        case 'create': {
          // The nucleus the permission was checked on, by the id cluster-notebook gives it.
          const group = await getNucleusGroup(b.nucleus, false, {});
          const nucleusId = group?.nuclei.find(n => n.name === b.nucleus)?.id;
          if (!nucleusId) return null;
          return createActivity({ activityType: b.activityType, nucleusId, startDate: b.startDate, studyItem: b.studyItem, facilitators: b.facilitators, participants: b.participants });
        }
      }
    })();
    if (!change) return NextResponse.json({ error: 'Nucleus not found' }, { status: 404 });
    return NextResponse.json({ change });
  });
}
