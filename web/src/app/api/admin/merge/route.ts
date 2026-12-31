import { NextResponse, type NextRequest } from 'next/server';
import { requireSignedIn } from '@/lib/routeAuth';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { ClusterNotebookCodedError, abandonMerge, canMergePeople, recheckMerge, archivingInSrpOn, getAdminClusters, getMergePreview, getPersonMerge, getPersonMerges, retryMerge, startMerge } from '@/lib/clusterNotebook';
import { parsePatch } from '@/lib/personEditBody';
import type { MergeKeeperRecords } from '@/lib/clusterNotebook';

// Merging two people (Q134, /admin/merge): Administrators only (cluster-notebook's canMergePeople, not requireAdmin, which
// also lets a CSO in). GET with can=1 says whether the caller may (#679); with no one named gives the clusters to search in; with keep and remove, the merge preview;
// with id, a started merge; with merges=open (or all), the list, newest first. POST starts a merge (with the keeper's chosen details and, #379, registration and Bahá'í ID); PATCH abandons,
// retries (step 3, #334) or rechecks (step 4, #336) one. Reading only reads cluster-notebook's database, never SRP; starting
// only queues work for the worker.
const FORBIDDEN = 'Only an Administrator can merge people.';
const NOT_FOUND = "One of these people wasn't found. Search again.";
// The preview's blockers; startMerge refuses with the first one, in cluster-notebook's words.
const BLOCKERS = new Set(['SAME_PERSON', 'NOT_SAME_CLUSTER', 'BOTH_HAVE_LOGIN', 'KEEP_NOT_IN_SRP', 'MERGE_OPEN', 'CHANGES_WAITING', 'REMOVE_IS_HOUSEHOLD_CONTACT', 'INVITATION_PENDING', 'PERSON_ARCHIVED', 'ARCHIVE_OPEN']);
// What a merge may change on the person kept: the details the preview compares.
const KEEPER_FIELDS = new Set(['firstName', 'familyName', 'sex', 'birthdate', 'estimatedBirthYear', 'address', 'phones', 'emails', 'devotionalHost']);
// The registration and Bahá'í ID a merge may set on the person kept (#379); a field left out keeps the keeper's value.
const RECORD_FIELDS = new Set(['registration', 'bahaiId']);
const isDate = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
function parseRecords(v: unknown): MergeKeeperRecords | null | { error: string } {
  if (v == null) return null;
  const wrong = { error: "Wrong registration or Bahá'í ID to keep." };
  if (typeof v !== 'object' || Array.isArray(v)) return wrong;
  const o = v as Record<string, unknown>;
  if (Object.keys(o).some(k => !RECORD_FIELDS.has(k))) return wrong;
  const out: MergeKeeperRecords = {};
  if ('registration' in o) {
    const r = o.registration as Record<string, unknown> | null;
    if (r !== null && (typeof r !== 'object' || typeof r.registered !== 'boolean' || (r.date != null && !isDate(r.date)))) return wrong;
    out.registration = r === null ? null : { registered: r.registered as boolean, date: (r.date as string | null | undefined) ?? null };
  }
  if ('bahaiId' in o) {
    if (o.bahaiId !== null && typeof o.bahaiId !== 'string') return wrong;
    out.bahaiId = o.bahaiId as string | null;
  }
  return Object.keys(out).length ? out : null;
}
const RECORD_REFUSED: Record<string, string> = {
  REGISTRATION_DATE_REQUIRED: 'A registration needs its date. Choose the other registration, or set it in SRP by hand after the merge.',
  REGISTRATION_DATE_WITHOUT_REGISTRATION: 'A registration date needs a registration. Look at the preview again.',
};
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

async function gate(): Promise<NextResponse | null> {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  if (!(await canMergePeople())) return NextResponse.json({ error: FORBIDDEN }, { status: 403 });
  return null;
}

function mergeError(e: unknown): NextResponse {
  if (e instanceof ClusterNotebookCodedError && e.code === 'STALE') {
    return NextResponse.json({ error: 'Something changed since this preview. Look at it again before merging.', code: e.code }, { status: 409 });
  }
  if (e instanceof ClusterNotebookCodedError && RECORD_REFUSED[e.code]) {
    return NextResponse.json({ error: RECORD_REFUSED[e.code], code: e.code }, { status: 400 });
  }
  if (e instanceof ClusterNotebookCodedError && BLOCKERS.has(e.code)) {
    return NextResponse.json({ error: e.upstreamMessage, code: e.code }, { status: 409 });
  }
  return clusterNotebookErrorResponse(e, { forbidden: FORBIDDEN, messages: { NOT_FOUND } });
}

const PATCH_REFUSED: Record<string, string> = {
  NOT_ABANDONABLE: "This merge can't be stopped now. It has been refreshed.",
  NOT_RETRYABLE: "This merge can't be tried again now. It has been refreshed.",
  NOT_WAITING_BY_HAND: "This merge isn't waiting for things done by hand any more. It has been refreshed.",
};

export async function GET(req: NextRequest) {
  const keep = (req.nextUrl.searchParams.get('keep') ?? '').trim();
  const remove = (req.nextUrl.searchParams.get('remove') ?? '').trim();
  const id = (req.nextUrl.searchParams.get('id') ?? '').trim();
  const list = req.nextUrl.searchParams.get('merges');
  try {
    // can=1 (#679): whether they may merge, for "Merge with…"; a no is an answer (200), not a 403 in the browser.
    if (req.nextUrl.searchParams.get('can') === '1') {
      const signedOut = await requireSignedIn();
      return signedOut ?? NextResponse.json({ canMerge: await canMergePeople() });
    }
    const refused = await gate();
    if (refused) return refused;
    if (list) return NextResponse.json({ merges: await getPersonMerges(list === 'open') });
    if (id) {
      const merge = await getPersonMerge(id);
      return merge ? NextResponse.json({ merge }) : NextResponse.json({ error: 'That merge was not found.' }, { status: 404 });
    }
    // archivingInSrpOn (#364): the Remove side offers archived people only while it is on.
    if (!keep && !remove) {
      const [clusters, archiving] = await Promise.all([getAdminClusters(), archivingInSrpOn()]);
      return NextResponse.json({ clusters, archivingInSrpOn: archiving });
    }
    if (!keep || !remove) return NextResponse.json({ error: 'Choose both people.' }, { status: 400 });
    return NextResponse.json({ preview: await getMergePreview(keep, remove) });
  } catch (e: unknown) {
    return mergeError(e);
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  try {
    const refused = await gate();
    if (refused) return refused;
    const keepId = text(body.keepId), removeId = text(body.removeId), token = text(body.token);
    if (!keepId || !removeId || !token) return NextResponse.json({ error: 'Choose both people.' }, { status: 400 });
    let keeper = null;
    if (body.keeper != null) {
      if (Object.keys(body.keeper).some(k => !KEEPER_FIELDS.has(k))) return NextResponse.json({ error: 'Wrong details to keep.' }, { status: 400 });
      const parsed = parsePatch(body.keeper);
      if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
      keeper = parsed;
    }
    const records = parseRecords(body.keeperRecords);
    if (records && 'error' in records) return NextResponse.json({ error: records.error }, { status: 400 });
    return NextResponse.json({ merge: await startMerge(keepId, removeId, token, keeper, records) });
  } catch (e: unknown) {
    return mergeError(e);
  }
}

// recheck: the "Done — check again" button (step 4, #336).
const ACTIONS: Record<string, (id: string) => Promise<unknown>> = { abandon: abandonMerge, retry: retryMerge, recheck: recheckMerge };

export async function PATCH(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  try {
    const refused = await gate();
    if (refused) return refused;
    const id = text(body.id);
    const run = ACTIONS[body.action as string];
    if (!id || !run) return NextResponse.json({ error: 'Missing merge or action' }, { status: 400 });
    return NextResponse.json({ merge: await run(id) });
  } catch (e: unknown) {
    if (e instanceof ClusterNotebookCodedError && PATCH_REFUSED[e.code]) {
      return NextResponse.json({ error: PATCH_REFUSED[e.code], code: e.code }, { status: 409 });
    }
    return mergeError(e);
  }
}
