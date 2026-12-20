import { NextResponse, type NextRequest } from 'next/server';
import {
  createParticipationSpace, getParticipationSpace, getParticipationSpaces, getSpaceKinds, updateParticipationSpace,
} from '@/lib/clusterNotebook';
import { parseSpaceBody, parseSpacePatch, spaceOwner, windowStart } from '@/lib/participation';
import { requireSignedIn, withOwnerPermission } from '@/lib/routeAuth';

// Participation spaces at a nucleus, a locality or a cluster (Gatherings card). GET lists live spaces, or with `space` returns
// one space's detail (records page via `offset`, 12-week people). Writes need edit access.
const ERRORS = {
  messages: {
    NAME_TAKEN: 'There is already a space with that name here.',
    REQUIRED_SPACE: "This one always exists, so it can't be archived or change kind.",
    INDIVIDUAL_NOT_FOUND: "One of the people named wasn't found.",
  },
};

const bad = (error: string) => NextResponse.json({ error }, { status: 400 });

export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const params = req.nextUrl.searchParams;
  const owner = spaceOwner(Object.fromEntries(params));
  if (!owner) return bad('Missing nucleus or place');
  const spaceId = params.get('space');
  const offsetText = params.get('offset');
  const offset = offsetText === null ? 0 : Number(offsetText);
  if (!Number.isInteger(offset) || offset < 0) return bad('Invalid offset');

  return withOwnerPermission(owner, 'read', async () => {
    if (spaceId) {
      const [space, kinds] = await Promise.all([
        getParticipationSpace(owner, spaceId, windowStart(new Date()), 20, offset),
        getSpaceKinds(),
      ]);
      if (!space) return NextResponse.json({ error: "That space wasn't found." }, { status: 404 });
      return NextResponse.json({ space, kinds });
    }
    const [result, kinds] = await Promise.all([getParticipationSpaces(owner), getSpaceKinds()]);
    if (!result) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json({ spaces: result.spaces, kinds });
  }, { errors: ERRORS });
}

export async function POST(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const body = await req.json().catch(() => null);
  const owner = spaceOwner(body);
  if (!owner) return bad('Missing nucleus or place');
  const parsed = parseSpaceBody(body);
  if (!parsed.ok) return bad(parsed.error);

  return withOwnerPermission(owner, 'write', async () => {
    const found = await getParticipationSpaces(owner);
    if (!found) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const { name, kind, mode } = parsed.value;
    const space = await createParticipationSpace(owner, found.id, name, kind, mode);
    return NextResponse.json({ space });
  }, { errors: ERRORS });
}

export async function PATCH(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const body = await req.json().catch(() => null);
  const owner = spaceOwner(body);
  if (!owner) return bad('Missing nucleus or place');
  const parsed = parseSpacePatch(body);
  if (!parsed.ok) return bad(parsed.error);

  return withOwnerPermission(owner, 'write', async () => {
    const space = await updateParticipationSpace(parsed.id, parsed.patch);
    return NextResponse.json({ space });
  }, { errors: ERRORS });
}
