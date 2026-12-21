import { NextResponse, type NextRequest } from 'next/server';
import {
  addHouseholdMember,
  createHousehold,
  getNucleusGroup,
  getNucleusHouseholds,
  getNucleusPeople,
  removeHouseholdMember,
  retryHouseholdSrp,
  setHouseholdContact,
  takeSrpHousehold,
} from '@/lib/clusterNotebook';
import { familyEntries } from '@/lib/households';
import { isId, parseAction, parsePersonName, type FamilyAction } from '@/lib/familyActions';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { requireSignedIn, withPermission } from '@/lib/routeAuth';

// The Families card's list: one entry per household, plus one per visible resident with no household. includeChildren=1
// (a parent page, #189) reads the nucleus with its child neighbourhoods; each entry says which nucleus it belongs to.
export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const name = req.nextUrl.searchParams.get('nucleus');
  if (!name) return NextResponse.json({ error: 'Missing nucleus' }, { status: 400 });

  return withPermission(name, 'read', async () => {
    if (req.nextUrl.searchParams.get('includeChildren') === '1') {
      const group = await getNucleusGroup(name, true, { people: true, households: true });
      if (!group?.households || !group.people) return NextResponse.json({ error: `Not found: ${name}` }, { status: 404 });
      return NextResponse.json({ families: familyEntries(group.households, group.people) });
    }
    const [households, people] = await Promise.all([getNucleusHouseholds(name), getNucleusPeople(name)]);
    if (!households || !people) return NextResponse.json({ error: `Not found: ${name}` }, { status: 404 });
    return NextResponse.json({ families: familyEntries(households, people) });
  });
}

// Household edits from the Families card: create, add a member, remove a member, set the contact, send to SRP again, take SRP's version.
const FORBIDDEN_TEXT = "You can't change this family.";

export async function POST(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 });
  }
  const record = body as Record<string, unknown>;
  // A nucleus's page, or a locality's or cluster's (#538), never both.
  if (isId(record.nucleus) === isId(record.place)) return NextResponse.json({ error: 'Missing nucleus' }, { status: 400 });
  const parsed = parseAction(record);
  if (typeof parsed === 'string') return NextResponse.json({ error: parsed }, { status: 400 });
  const errors = { forbidden: FORBIDDEN_TEXT, name: parsePersonName(record.personName) };

  // From a place's page there is no nucleus to check: cluster-notebook checks each person, as for a move
  // (confirmed with cluster-notebook 2026-12-20), and its FORBIDDEN gets the same words.
  if (!isId(record.nucleus)) {
    try {
      return NextResponse.json({ household: await change(parsed) });
    } catch (e: unknown) {
      return clusterNotebookErrorResponse(e, errors);
    }
  }
  return withPermission(record.nucleus, 'write', async () => NextResponse.json({ household: await change(parsed) }), { denied: FORBIDDEN_TEXT, errors });
}

// One change to a family, as the Families card asks for it.
async function change(parsed: FamilyAction) {
  switch (parsed.action) {
    case 'create': return createHousehold(parsed.contactId, parsed.memberIds);
    case 'add': return addHouseholdMember(parsed.householdId, parsed.individualId, parsed.fromHouseholdId);
    case 'remove': return removeHouseholdMember(parsed.householdId, parsed.individualId);
    case 'contact': return setHouseholdContact(parsed.householdId, parsed.individualId);
    case 'retry': return retryHouseholdSrp(parsed.householdId);
    case 'take': return takeSrpHousehold(parsed.householdId);
  }
}
