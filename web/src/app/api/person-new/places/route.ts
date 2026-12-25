import { NextResponse } from 'next/server';
import { circleCreatePlaces } from '@/lib/clusterNotebook';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { requireSignedIn } from '@/lib/routeAuth';

// A tutor's Add person (activity-ui #4, cluster-notebook #628): where they may add someone, in every cluster they tutor
// in. It reads only the caller's own places, so there is no permission to check beyond being signed in.
export async function GET() {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  try {
    return NextResponse.json({ places: await circleCreatePlaces() });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
