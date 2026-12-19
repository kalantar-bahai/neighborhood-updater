import { NextResponse, type NextRequest } from 'next/server';
import { retryLeftHouseholdSrp } from '@/lib/clusterNotebook';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { requireSignedIn } from '@/lib/routeAuth';

// Send to SRP again that someone left a family (#489). No nucleus: the person may be open from Home's search or Admin,
// and the family they left may be gone. cluster-notebook allows those who may take them out of it.
export async function POST(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  const body = await req.json().catch(() => null);
  const individualId: unknown = body?.individualId;
  if (typeof individualId !== 'string' || !individualId) return NextResponse.json({ error: 'Missing parameter' }, { status: 400 });
  try {
    return NextResponse.json({ leaving: await retryLeftHouseholdSrp(individualId) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e, { forbidden: "You can't change this family." });
  }
}
