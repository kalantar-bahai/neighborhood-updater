import { NextResponse, type NextRequest } from 'next/server';
import { getNucleusCounts, getNucleusGroup } from '@/lib/clusterNotebook';
import { requireSignedIn, withPermission } from '@/lib/routeAuth';

// The nucleus's member count, the Overview's "(x)" counts and the activities card's group totals, re-read by the page after each change on it so
// those figures update at once. Much cheaper than GET /api/nucleus, which reads the whole page. `group` always carries
// childCount (the page's switch, #189); with includeChildren=1 also the totals over the child neighbourhoods.
export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const name = req.nextUrl.searchParams.get('name');
  if (!name) return NextResponse.json({ error: 'Missing name' }, { status: 400 });

  return withPermission(name, 'read', async () => {
    // includeChildren=1: a parent page's "including" (totals and named counts over the group); =0: a parent page's
    // own view (its named counts without the children, #193); absent: only the child count, for the switch.
    const scopeParam = req.nextUrl.searchParams.get('includeChildren');
    const withChildren = scopeParam === '1';
    const parts = withChildren ? { counts: true, named: true } : scopeParam === '0' ? { named: true } : {};
    // The group read never holds up the counts: if it fails, the page just shows no switch (and no totals).
    const [counts, group] = await Promise.all([
      getNucleusCounts(name),
      getNucleusGroup(name, withChildren, parts).catch((e: unknown) => {
        console.error('nucleus group read failed:', e instanceof Error ? e.message : e);
        return null;
      }),
    ]);
    if (!counts) return NextResponse.json({ error: `Not found: ${name}` }, { status: 404 });
    return NextResponse.json({ ...counts, group });
  });
}
