import { NextResponse, type NextRequest } from 'next/server';
import { createPerson, newPersonTemplate } from '@/lib/clusterNotebook';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { parsePatch } from '@/lib/personEditBody';
import { nucleusPlace } from '@/lib/nucleusPlace';
import { requireSignedIn } from '@/lib/routeAuth';

// Add person (coordinator 2026-12-12): the form for someone not made yet, and one Save that makes them with every field
// and their Neighborhood, all or nothing (cluster-notebook newPersonTemplate / createPerson). cluster-notebook checks
// that the caller may create an individual in the cluster; nothing goes to SRP.
const FORBIDDEN = "You can't add people in this cluster.";

export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  const cluster = req.nextUrl.searchParams.get('cluster') ?? '';
  if (!cluster) return NextResponse.json({ error: 'Missing parameter' }, { status: 400 });
  try {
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
  let moveTo: string | null = null;
  if (moveToNucleus) {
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
