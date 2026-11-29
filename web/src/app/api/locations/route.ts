import { NextResponse, type NextRequest } from 'next/server';
import { getLocationOptions } from '@/lib/clusterNotebook';
import { requireSignedIn, withPermission } from '@/lib/routeAuth';

export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const cluster = req.nextUrl.searchParams.get('cluster');
  if (!cluster) return NextResponse.json({ error: 'Missing cluster' }, { status: 400 });

  return withPermission(cluster, 'createNucleus', async () => {
    const localities = await getLocationOptions(cluster);
    return NextResponse.json({ localities });
  });
}
