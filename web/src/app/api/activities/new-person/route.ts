import { NextResponse, type NextRequest } from 'next/server';
import { createIndividual, getLocationOptions, getMoveContext, getNucleusFields, moveIndividuals, updatePersonDetails } from '@/lib/clusterNotebook';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { parseNewPerson, placeFor } from '@/lib/newActivityPerson';
import { requireSignedIn, withPermission } from '@/lib/routeAuth';

// Someone SRP doesn't have yet, made ready to add to an activity (#261). Confirmed with cluster-notebook 2026-12-03:
// createIndividual (first name only, placed at the cluster) → moveIndividuals to a place with a locality →
// updatePersonDetails (family name, sex, birthdate or estimated year). SRP gets them when the activity change is sent.
// Needs edit access to the nucleus. GET says whether the form must ask for a locality.

async function clusterOf(nucleus: string, cluster: string | null | undefined): Promise<string | null> {
  return cluster ?? (await getNucleusFields(nucleus))?.cluster?.name ?? null;
}

export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  const nucleus = req.nextUrl.searchParams.get('nucleus');
  if (!nucleus) return NextResponse.json({ error: 'Missing nucleus' }, { status: 400 });

  return withPermission(nucleus, 'write', async () => {
    const ctx = await getMoveContext(nucleus);
    if (placeFor(ctx?.location ?? null).kind === 'here') return NextResponse.json({ ask: false, localities: [] });
    const cluster = await clusterOf(nucleus, ctx?.location?.cluster);
    const localities = cluster ? await getLocationOptions(cluster) : [];
    return NextResponse.json({ ask: true, localities: localities.map(l => ({ id: l.id, name: l.name })) });
  });
}

export async function POST(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  const parsed = parseNewPerson(await req.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const p = parsed.value;

  return withPermission(p.nucleus, 'write', async () => {
    // Where they go, settled before anyone is created.
    const ctx = await getMoveContext(p.nucleus);
    const place = placeFor(ctx?.location ?? null);
    let locationId: string;
    if (place.kind === 'here') {
      locationId = place.locationId;
    } else {
      const cluster = await clusterOf(p.nucleus, ctx?.location?.cluster);
      const localities = cluster ? await getLocationOptions(cluster) : [];
      if (!p.localityId || !localities.some(l => l.id === p.localityId)) {
        return NextResponse.json({ error: 'Choose the locality where they live.' }, { status: 400 });
      }
      locationId = p.localityId;
    }

    const individual = await createIndividual(p.firstName, p.nucleus);
    const person = { id: individual.id, name: `${p.firstName} ${p.familyName}` };
    try {
      await moveIndividuals([individual.id], locationId, false);
      await updatePersonDetails(individual.id, null, { familyName: p.familyName, sex: p.sex, ...p.birth });
    } catch (e: unknown) {
      // They exist now: say so, with their id, rather than leave a second "Create" to make a duplicate.
      clusterNotebookErrorResponse(e);
      return NextResponse.json({ person, incomplete: `${person.name} was added, but not all of their details were saved. Add their details, then try again.` });
    }
    return NextResponse.json({ person });
  });
}
