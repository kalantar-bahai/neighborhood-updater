// The body of POST /api/activities/changes (#259): one guided change to an activity, checked before it reaches
// cluster-notebook. Only the fields each action takes are kept.
import type { ActivityRole, ActivityTypeCode } from './clusterNotebook/activities';
import { activityTypeFromParam } from './activityView';

// Whose page it comes from: a nucleus (by name), or a locality's or cluster's page (#538, by id). A cluster's create names
// the locality it is at.
type Base = { nucleus: string } | { place: string; locality?: string };
export type ActivityChangeBody = Base & (
  | { action: 'add' | 'remove'; activityId: string; individualId: string; role: ActivityRole }
  | {
    action: 'complete'; activityId: string; endDate: string;
    marks: { individualId: string; completed: boolean }[];
    addedBefore: { individualId: string; role: ActivityRole }[];
    next: { studyItem: string; startDate: string; continuing: string[] } | null;
  }
  | { action: 'suspend'; activityId: string; endDate: string }
  | { action: 'create'; activityType: ActivityTypeCode; startDate: string; studyItem: string; facilitators: string[]; participants: string[] }
  | { action: 'correct'; activityId: string; studyItem: string; itemStartDate: string; individualId: string; completed: boolean }
  | { action: 'cancel' | 'dismiss'; changeId: string }
);

type Result = { ok: true; value: ActivityChangeBody } | { ok: false; error: string };

const ROLES: ActivityRole[] = ['FACILITATOR', 'PARTICIPANT'];
const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const ids = (v: unknown) => (Array.isArray(v) && v.every(x => typeof x === 'string' && x) ? (v as string[]) : null);
const role = (v: unknown) => (ROLES.includes(v as ActivityRole) ? (v as ActivityRole) : null);

export function parseActivityChange(body: unknown): Result {
  const b = (body ?? {}) as Record<string, unknown>;
  const nucleus = text(b.nucleus), place = text(b.place), locality = text(b.locality);
  if (!nucleus === !place) return { ok: false, error: 'Missing nucleus' };
  const owner: Base = nucleus ? { nucleus } : { place: place! };
  const createOwner: Base = nucleus ? { nucleus } : { place: place!, ...(locality ? { locality } : {}) };
  const fail = (error: string): Result => ({ ok: false, error });
  const done = (value: ActivityChangeBody): Result => ({ ok: true, value });
  const activityId = text(b.activityId);
  const needsActivity = ['add', 'remove', 'complete', 'suspend', 'correct'].includes(String(b.action));
  if (needsActivity && !activityId) return fail('Missing activity');

  switch (b.action) {
    case 'add':
    case 'remove': {
      const individualId = text(b.individualId);
      if (!individualId) return fail('Missing person');
      const r = role(b.role);
      if (!r) return fail('Invalid role');
      return done({ ...owner, action: b.action, activityId: activityId!, individualId, role: r });
    }
    case 'complete': {
      if (!isDate(b.endDate)) return fail('Invalid date');
      const marks = Array.isArray(b.marks) && b.marks.every(m => text(m?.individualId) && typeof m?.completed === 'boolean')
        ? (b.marks as { individualId: string; completed: boolean }[]).map(m => ({ individualId: m.individualId, completed: m.completed }))
        : null;
      if (!marks) return fail('Invalid marks');
      const addedBefore = Array.isArray(b.addedBefore) && b.addedBefore.every(p => text(p?.individualId) && role(p?.role))
        ? (b.addedBefore as { individualId: string; role: ActivityRole }[]).map(p => ({ individualId: p.individualId, role: p.role }))
        : null;
      if (!addedBefore) return fail('Invalid people');
      let next: { studyItem: string; startDate: string; continuing: string[] } | null = null;
      if (b.next !== null && b.next !== undefined) {
        const n = b.next as Record<string, unknown>;
        const studyItem = text(n.studyItem), continuing = ids(n.continuing);
        if (!studyItem || !isDate(n.startDate) || !continuing) return fail('Invalid next item');
        next = { studyItem, startDate: n.startDate, continuing };
      }
      return done({ ...owner, action: 'complete', activityId: activityId!, endDate: b.endDate, marks, addedBefore, next });
    }
    case 'suspend':
      if (!isDate(b.endDate)) return fail('Invalid date');
      return done({ ...owner, action: 'suspend', activityId: activityId!, endDate: b.endDate });
    case 'create': {
      const type = activityTypeFromParam(typeof b.activityType === 'string' ? b.activityType : null);
      if (!type) return fail('Unknown activity type');
      const studyItem = text(b.studyItem), facilitators = ids(b.facilitators), participants = ids(b.participants);
      if (!isDate(b.startDate)) return fail('Invalid date');
      if (!studyItem) return fail('Missing study item');
      if (!facilitators || !participants) return fail('Invalid people');
      return done({ ...createOwner, action: 'create', activityType: type.code, startDate: b.startDate, studyItem, facilitators, participants });
    }
    case 'correct': {
      const studyItem = text(b.studyItem), individualId = text(b.individualId);
      if (!studyItem || !isDate(b.itemStartDate)) return fail('Invalid study item');
      if (!individualId) return fail('Missing person');
      if (typeof b.completed !== 'boolean') return fail('Invalid mark');
      return done({ ...owner, action: 'correct', activityId: activityId!, studyItem, itemStartDate: b.itemStartDate, individualId, completed: b.completed });
    }
    case 'cancel':
    case 'dismiss': {
      const changeId = text(b.changeId);
      if (!changeId) return fail('Missing change');
      return done({ ...owner, action: b.action, changeId });
    }
    default:
      return fail('Unknown action');
  }
}
