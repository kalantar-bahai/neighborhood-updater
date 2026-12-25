import { NextResponse, type NextRequest } from 'next/server';
import { createPerson, getClusters, getLocationOptions, getNucleusFields, getPersonNuclei, newPersonTemplate } from '@/lib/clusterNotebook';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { parsePatch } from '@/lib/personEditBody';
import { nucleusPlace } from '@/lib/nucleusPlace';
import { requireSignedIn } from '@/lib/routeAuth';
import { addScope, type AddScope } from '@kalantar-bahai/activity-ui';

// Add person (coordinator 2026-12-12): the form for someone not made yet, and one Save that makes them with every field
// and their Neighborhood, all or nothing (cluster-notebook newPersonTemplate / createPerson). cluster-notebook checks
// that the caller may create an individual in the cluster; nothing goes to SRP.
const FORBIDDEN = "You can't add people in this cluster.";

// ?can=1 (Q195): whether "Add “name”…" is offered: the cluster (given, or the nucleus's) when the user may create a
// person there (createableEntityTypes has "individual", the check createPerson enforces). Q201: else, on a nucleus their
// role puts in scope, the Neighborhoods they may add into (only). Nothing for neither.
async function canAdd(nucleus: string | null, given: string | null): Promise<AddScope | null> {
  const cluster = given ?? (nucleus ? (await getNucleusFields(nucleus))?.cluster?.name ?? null : null);
  if (!cluster) return null;
  const allowed = Boolean((await getClusters()).find(c => c.name === cluster)?.myPermissions.createableEntityTypes.includes('individual'));
  if (allowed || !nucleus || given) return addScope(cluster, allowed, nucleus, []);
  const nuclei = (await getPersonNuclei()).map(n => ({ name: n.name, nucleusType: n.nucleusType, cluster: n.cluster.name, individual: n.myPermissions.createableEntityTypes.includes('individual') }));
  return addScope(cluster, false, nucleus, nuclei);
}

export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  if (req.nextUrl.searchParams.get('can')) {
    try {
      const scope = await canAdd(req.nextUrl.searchParams.get('nucleus'), req.nextUrl.searchParams.get('cluster'));
      return NextResponse.json(scope ?? { cluster: null, only: null });
    } catch (e: unknown) {
      return clusterNotebookErrorResponse(e);
    }
  }
  const cluster = req.nextUrl.searchParams.get('cluster') ?? '';
  if (!cluster) return NextResponse.json({ error: 'Missing parameter' }, { status: 400 });
  try {
    // ?localities=1: the cluster's localities, offered under the neighborhoods for a class, group or study circle (Q195).
    if (req.nextUrl.searchParams.get('localities')) {
      return NextResponse.json({ localities: (await getLocationOptions(cluster)).map(l => ({ id: l.id, name: l.name })) });
    }
    return NextResponse.json({ details: await newPersonTemplate(cluster) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e, { forbidden: FORBIDDEN });
  }
}

export async function POST(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  const body = await req.json().catch(() => null);
  const cluster = typeof body?.cluster === 'string' ? body.cluster : '';
  if (!cluster) return NextResponse.json({ error: 'Missing parameter' }, { status: 400 });
  const patch = parsePatch(body.patch);
  if ('error' in patch) return NextResponse.json({ error: patch.error }, { status: 400 });
  const moveToNucleus = typeof body.moveToNucleus === 'string' && body.moveToNucleus ? body.moveToNucleus : null;
  // A locality (Q195, classes, groups and study circles): its own Location.id; cluster-notebook checks it's in the cluster.
  const moveToLocation = typeof body.moveToLocation === 'string' && body.moveToLocation ? body.moveToLocation : null;
  let moveTo: string | null = moveToLocation;
  if (moveToNucleus && !moveToLocation) {
    const place = await nucleusPlace(moveToNucleus);
    if ('response' in place) return place.response;
    moveTo = place.locationId;
  }
  try {
    return NextResponse.json({ details: await createPerson(cluster, patch, moveTo) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e, { forbidden: FORBIDDEN, messages: { OTHER_CLUSTER: 'That neighborhood is in another cluster.' } });
  }
}
