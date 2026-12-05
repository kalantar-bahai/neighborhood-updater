import { NextResponse, type NextRequest } from 'next/server';
import { getNucleusBoundaries } from '@/lib/clusterNotebook';
import { requireSignedIn, withPermission } from '@/lib/routeAuth';

// The nucleus's boundaries, for the map card (#297). Read only when that card opens, since the shapes are large.
export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const name = req.nextUrl.searchParams.get('name');
  if (!name) return NextResponse.json({ error: 'Missing name' }, { status: 400 });

  return withPermission(name, 'read', async () => {
    const boundaries = await getNucleusBoundaries(name);
    if (!boundaries) return NextResponse.json({ error: `Not found: ${name}` }, { status: 404 });
    return NextResponse.json({ boundaries });
  });
}
