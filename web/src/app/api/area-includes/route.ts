import { NextResponse, type NextRequest } from 'next/server';
import { addAreaIncludes, addAreaLocalities, ClusterNotebookCodedError, getAreaIncludes, getIncludeCandidates, removeAreaIncludes, removeAreaLocalities } from '@/lib/clusterNotebook';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { requireSignedIn, withPermission } from '@/lib/routeAuth';

// What an Area includes, and what the caller may add (#550). cluster-notebook decides who may add what: candidates
// are the nuclei the caller may add now, and both the Area and each nucleus must be editable by them.
// ?candidates=1 reads only those, for the picker: a separate request, so a failure there can't hide the include list.
export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  const name = req.nextUrl.searchParams.get('nucleus');
  if (!name) return NextResponse.json({ error: 'Missing nucleus' }, { status: 400 });
  return withPermission(name, 'read', async () => {
    if (req.nextUrl.searchParams.get('candidates') === '1') {
      const candidates = await getIncludeCandidates(name);
      if (!candidates) return NextResponse.json({ error: `Not found: ${name}` }, { status: 404 });
      return NextResponse.json({ candidates });
    }
    const area = await getAreaIncludes(name);
    if (!area) return NextResponse.json({ error: `Not found: ${name}` }, { status: 404 });
    return NextResponse.json({ includes: area.includes });
  });
}

// The refusals that name a nucleus (extensions.nucleusId); "{name}" is filled with its name.
const NAMED = {
  AREA_IN_AREA: '{name} is an Area or holds one.',
  NOT_IN_AREA_PLACE: "{name} isn't in this Area's locality.",
  OTHER_CLUSTER: '{name} is in another cluster.',
};
const ids = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x !== '') : []);

// Add first, then remove: each is its own call (adding is all or none), and the answer is a fresh read. Nuclei and
// localities (#626) each have their own pair; both adds go before either remove.
export async function POST(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  const body = await req.json().catch(() => ({})) as { nucleus?: unknown; add?: unknown; remove?: unknown; addLocalities?: unknown; removeLocalities?: unknown };
  const name = typeof body.nucleus === 'string' ? body.nucleus : '';
  const add = ids(body.add), remove = ids(body.remove), addLoc = ids(body.addLocalities), removeLoc = ids(body.removeLocalities);
  if (!name) return NextResponse.json({ error: 'Missing nucleus' }, { status: 400 });
  if (add.length + remove.length + addLoc.length + removeLoc.length === 0) return NextResponse.json({ error: 'Nothing to change' }, { status: 400 });
  return withPermission(name, 'write', async () => {
    const area = await getAreaIncludes(name);
    if (!area) return NextResponse.json({ error: `Not found: ${name}` }, { status: 404 });
    try {
      if (add.length) await addAreaIncludes(area.id, add);
      if (addLoc.length) await addAreaLocalities(area.id, addLoc);
      if (remove.length) await removeAreaIncludes(area.id, remove);
      if (removeLoc.length) await removeAreaLocalities(area.id, removeLoc);
    } catch (e: unknown) {
      const id = e instanceof ClusterNotebookCodedError ? e.extensions.nucleusId : undefined;
      // A refused add names a candidate: read them only then, and a failure there just leaves it unnamed.
      const candidates = id ? await getIncludeCandidates(name).catch(() => null) : null;
      const named = [...(candidates?.nuclei ?? []), ...area.includes.nuclei].find(n => n.id === id)?.name;
      return clusterNotebookErrorResponse(e, { name: named ?? 'One of them', messages: NAMED, forbidden: "You can't change what this Area includes." });
    }
    const next = await getAreaIncludes(name);
    return NextResponse.json({ includes: next?.includes ?? area.includes });
  }, { denied: "You can't change what this Area includes." });
}
