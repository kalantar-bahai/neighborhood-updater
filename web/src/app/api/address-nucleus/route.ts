import { NextResponse, type NextRequest } from 'next/server';
import { suggestNucleusForAddress } from '@/lib/clusterNotebook';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { requireSignedIn } from '@/lib/routeAuth';

// Edit details' "Use <nucleus>" (Q191 part C): the nucleus an address typed for this person belongs to, from what we
// hold only (cluster-notebook #433, suggestNucleusForAddress); null when it can't tell. Only for those who may edit
// the person, which cluster-notebook checks.
export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  const individualId = req.nextUrl.searchParams.get('individualId') ?? '';
  const address = (req.nextUrl.searchParams.get('address') ?? '').trim();
  if (!individualId || !address) return NextResponse.json({ error: 'Missing parameter' }, { status: 400 });
  try {
    return NextResponse.json({ suggestion: await suggestNucleusForAddress(individualId, address) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e, { forbidden: "You can't edit this person." });
  }
}
