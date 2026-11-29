import { NextResponse, type NextRequest } from 'next/server';
import {
  addHouseholdMember,
  createHousehold,
  getNucleusHouseholds,
  getNucleusPeople,
  removeHouseholdMember,
  retryHouseholdSrp,
  setHouseholdContact,
  takeSrpHousehold,
} from '@/lib/clusterNotebook';
import { familyEntries } from '@/lib/households';
import { isId, parseAction, parsePersonName } from '@/lib/familyActions';
import { requireSignedIn, withPermission } from '@/lib/routeAuth';

// The Families card's list: one entry per household, plus one per visible resident with no household.
export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const name = req.nextUrl.searchParams.get('nucleus');
  if (!name) return NextResponse.json({ error: 'Missing nucleus' }, { status: 400 });

  return withPermission(name, 'read', async () => {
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
  if (!isId(record.nucleus)) return NextResponse.json({ error: 'Missing nucleus' }, { status: 400 });
  const parsed = parseAction(record);
  if (typeof parsed === 'string') return NextResponse.json({ error: parsed }, { status: 400 });

  return withPermission(record.nucleus, 'write', async () => {
    let household;
    switch (parsed.action) {
      case 'create':
        household = await createHousehold(parsed.contactId, parsed.memberIds);
        break;
      case 'add':
        household = await addHouseholdMember(parsed.householdId, parsed.individualId, parsed.fromHouseholdId);
        break;
      case 'remove':
        household = await removeHouseholdMember(parsed.householdId, parsed.individualId);
        break;
      case 'contact':
        household = await setHouseholdContact(parsed.householdId, parsed.individualId);
        break;
      case 'retry':
        household = await retryHouseholdSrp(parsed.householdId);
        break;
      case 'take':
        household = await takeSrpHousehold(parsed.householdId);
        break;
    }
    return NextResponse.json({ household });
  }, { denied: FORBIDDEN_TEXT, errors: { forbidden: FORBIDDEN_TEXT, name: parsePersonName(record.personName) } });
}
