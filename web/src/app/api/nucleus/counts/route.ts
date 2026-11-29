import { NextResponse, type NextRequest } from 'next/server';
import { getNucleusCounts } from '@/lib/clusterNotebook';
import { requireSignedIn, withPermission } from '@/lib/routeAuth';

// The nucleus's member count, the Overview's "(x)" counts and the activities card's group totals, re-read by the page after each change on it so
// those figures update at once. Much cheaper than GET /api/nucleus, which reads the whole page.
export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const name = req.nextUrl.searchParams.get('name');
  if (!name) return NextResponse.json({ error: 'Missing name' }, { status: 400 });

  return withPermission(name, 'read', async () => {
    const counts = await getNucleusCounts(name);
    if (!counts) return NextResponse.json({ error: `Not found: ${name}` }, { status: 404 });
    return NextResponse.json(counts);
  });
}
