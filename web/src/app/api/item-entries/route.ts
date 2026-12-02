import { NextResponse, type NextRequest } from 'next/server';
import { itemEntryChoices, itemEntryYears } from '@/lib/clusterNotebook';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { requireSignedIn } from '@/lib/routeAuth';

// Quick fill for an item of entries by year (Summer of Service, cluster-notebook #206): ?definitionId= answers the years
// with entries; with &year= that year's combinations. cluster-notebook decides who may ask; Edit details falls back to
// typing the entry in when it says no.
export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const definitionId = req.nextUrl.searchParams.get('definitionId') ?? '';
  const year = req.nextUrl.searchParams.get('year');
  if (!definitionId || (year !== null && !/^\d{1,4}$/.test(year))) return NextResponse.json({ error: 'Missing parameter' }, { status: 400 });

  try {
    if (year === null) return NextResponse.json({ years: await itemEntryYears(definitionId) });
    return NextResponse.json({ choices: await itemEntryChoices(definitionId, Number(year)) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
