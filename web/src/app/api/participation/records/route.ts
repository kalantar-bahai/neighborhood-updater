import { NextResponse, type NextRequest } from 'next/server';
import { createParticipationRecord, deleteParticipationRecord, updateParticipationRecord } from '@/lib/clusterNotebook';
import { parseRecordBody, parseRecordPatch, spaceOwner, type SpaceOwner } from '@/lib/participation';
import { requireSignedIn, withOwnerPermission } from '@/lib/routeAuth';

// Records in a participation space. All writes need edit access to the nucleus, or to record at the place (#496); cluster-notebook checks the
// record's own nucleus or place too.
const ERRORS = {
  messages: {
    NAME_TAKEN: 'There is already a space with that name here.',
    INDIVIDUAL_NOT_FOUND: "One of the people named wasn't found.",
  },
};

const bad = (error: string) => NextResponse.json({ error }, { status: 400 });

// Sign-in and body checks shared by every handler. Returns a response to send, or the body.
async function gate(req: NextRequest): Promise<{ response: NextResponse } | { body: Record<string, unknown>; owner: SpaceOwner }> {
  const signedOut = await requireSignedIn();
  if (signedOut) return { response: signedOut };
  const body = await req.json().catch(() => null);
  const owner = spaceOwner(body);
  if (!owner) return { response: bad('Missing nucleus or place') };
  return { body, owner };
}

export async function POST(req: NextRequest) {
  const g = await gate(req);
  if ('response' in g) return g.response;
  const parsed = parseRecordBody(g.body);
  if (!parsed.ok) return bad(parsed.error);

  return withOwnerPermission(g.owner, 'write', async () => {
    const { spaceId, ...input } = parsed.value;
    const record = await createParticipationRecord(spaceId, input);
    return NextResponse.json({ record });
  }, { errors: ERRORS });
}

export async function PATCH(req: NextRequest) {
  const g = await gate(req);
  if ('response' in g) return g.response;
  const parsed = parseRecordPatch(g.body);
  if (!parsed.ok) return bad(parsed.error);

  return withOwnerPermission(g.owner, 'write', async () => {
    const record = await updateParticipationRecord(parsed.id, parsed.patch);
    return NextResponse.json({ record });
  }, { errors: ERRORS });
}

export async function DELETE(req: NextRequest) {
  const g = await gate(req);
  if ('response' in g) return g.response;
  const id = g.body.id;
  if (typeof id !== 'string' || !id) return bad('Missing record.');

  return withOwnerPermission(g.owner, 'write', async () => {
    const deleted = await deleteParticipationRecord(id);
    return NextResponse.json({ deleted });
  }, { errors: ERRORS });
}
