import { NextResponse, type NextRequest } from 'next/server';
import { getNucleusWorkers, updateNucleusWorkers, individualDisplayName } from '@/lib/clusterNotebook';
import type { Individual } from '@/lib/clusterNotebook';
import { INFORMAL_WORKER_TYPES } from '@/lib/config';
import type { Worker } from '@/types';
import { requireSignedIn, withPermission } from '@/lib/routeAuth';

function toWorkers(individuals: Individual[]): Worker[] {
  return individuals.map(ind => ({ id: ind.id, name: individualDisplayName(ind), email: ind.email }));
}

export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const name = req.nextUrl.searchParams.get('nucleus');
  const type = req.nextUrl.searchParams.get('type');
  if (!name) return NextResponse.json({ error: 'Missing nucleus' }, { status: 400 });
  if (!type) return NextResponse.json({ error: 'Missing type' }, { status: 400 });

  return withPermission(name, 'read', async () => {
    const workers = await getNucleusWorkers(name, type, req.nextUrl.searchParams.get('includeHidden') === '1');
    return NextResponse.json({ workers: toWorkers(workers) });
  });
}

export async function POST(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const { nucleus, type, personIds, includesHidden } = await req.json();
  if (!nucleus) return NextResponse.json({ error: 'Missing nucleus' }, { status: 400 });
  if (!type) return NextResponse.json({ error: 'Missing type' }, { status: 400 });
  if (!Array.isArray(personIds)) return NextResponse.json({ error: 'personIds must be an array' }, { status: 400 });

  return withPermission(nucleus, 'assignRoles', async (permissions) => {
    const isInformal = (INFORMAL_WORKER_TYPES as readonly string[]).includes(type);
    if (!isInformal && !permissions.assignableRoles.includes(type)) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    const workers = await updateNucleusWorkers(nucleus, type, personIds, includesHidden === true);
    return NextResponse.json({ workers: toWorkers(workers) });
  });
}
