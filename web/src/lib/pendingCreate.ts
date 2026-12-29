// A new activity still waiting for SRP, on the activity list (the drawing of waiting changes on an activity is
// activity-ui's shownActivity, #638).
import type { ActivityChange } from './clusterNotebook/activities';
import { formatDate } from './people';

// A new activity waiting for SRP, as its list line: what it studies, since when, how many take part, the teachers.
export function pendingCreateLine(c: ActivityChange): string {
  const kids = c.people.filter(p => p.role === 'PARTICIPANT').length;
  const teachers = c.people.filter(p => p.role === 'FACILITATOR').map(p => (p.name ?? '').split(' ')[0]).filter(Boolean).join(', ');
  return [c.item?.name, c.startDate ? `since ${formatDate(c.startDate)}` : null, kids === 1 ? '1 participant' : `${kids} participants`, teachers || null]
    .filter(Boolean).join(' · ');
}
