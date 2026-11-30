import { NextResponse, type NextRequest } from 'next/server';
import { getLocationOptions } from '@/lib/clusterNotebook';
import { requireSignedIn, withPermission } from '@/lib/routeAuth';
import { serverTimer } from '@/lib/serverTiming';

// A cluster's localities, for the new-nucleus form. Server-Timing says where the time went (#179): sign-in check,
// permission check, the localities query.
export async function GET(req: NextRequest) {
  const timer = serverTimer();
  const signedOut = await timer.time('auth', requireSignedIn);
  if (signedOut) return signedOut;

  const cluster = req.nextUrl.searchParams.get('cluster');
  if (!cluster) return NextResponse.json({ error: 'Missing cluster' }, { status: 400 });

  const res = await timer.time('permission', () => withPermission(cluster, 'createNucleus', async () => {
    const localities = await timer.time('localities', () => getLocationOptions(cluster));
    return NextResponse.json({ localities });
  }));
  // 'permission' includes the localities query when it ran; the header lists both.
  res.headers.set('Server-Timing', timer.header());
  return res;
}
