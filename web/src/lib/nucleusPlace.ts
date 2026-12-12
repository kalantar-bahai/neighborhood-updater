import { NextResponse } from 'next/server';
import { getMoveContext } from '@/lib/clusterNotebook';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { placeFor } from '@/lib/newActivityPerson';

// The place a nucleus chosen as someone's Neighborhood stands for, as a moveTo (Edit details, Add person): its own
// place, or a 400 when it has none, or cluster-notebook's refusal.
export async function nucleusPlace(nucleus: string): Promise<{ locationId: string } | { response: NextResponse }> {
  try {
    const place = placeFor((await getMoveContext(nucleus))?.location ?? null);
    if (place.kind !== 'here') return { response: NextResponse.json({ error: `${nucleus} has no place of its own to move people to.` }, { status: 400 }) };
    return { locationId: place.locationId };
  } catch (e: unknown) {
    return { response: clusterNotebookErrorResponse(e) };
  }
}
