import { NextResponse, type NextRequest } from 'next/server';
import { clearCaution, setCaution } from '@/lib/clusterNotebook';
import { validateCaution } from '@/lib/caution';
import { requireSignedIn, withPermission } from '@/lib/routeAuth';

// A person's caution (stage 5), saved apart from Edit details' main Save. Only an Administrator or CSO of the person's
// cluster may set or clear one, which cluster-notebook checks; this route requires only that the caller can see the
// nucleus the person was opened from.
const OPTS = { errors: { forbidden: 'Only an Administrator or CSO can change a caution.', messages: { NOT_FOUND: 'Person not found.' } } };

async function target(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const { nucleus, individualId } = body ?? {};
  if (typeof nucleus !== 'string' || !nucleus || typeof individualId !== 'string' || !individualId) return null;
  return { body, nucleus, individualId };
}

export async function POST(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  const t = await target(req);
  if (!t) return NextResponse.json({ error: 'Missing parameter' }, { status: 400 });
  const { warning, reason } = t.body;
  if (typeof warning !== 'string' || (reason !== null && reason !== undefined && typeof reason !== 'string')) {
    return NextResponse.json({ error: 'Wrong value' }, { status: 400 });
  }
  const errors = validateCaution(warning, reason ?? '');
  if (errors.warning || errors.reason) return NextResponse.json({ error: errors.warning ?? errors.reason }, { status: 400 });

  return withPermission(t.nucleus, 'read', async () => {
    const caution = await setCaution(t.individualId, warning.trim(), reason?.trim() || null);
    return NextResponse.json({ caution });
  }, OPTS);
}

export async function DELETE(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  const t = await target(req);
  if (!t) return NextResponse.json({ error: 'Missing parameter' }, { status: 400 });
  return withPermission(t.nucleus, 'read', async () => {
    const cleared = await clearCaution(t.individualId);
    return NextResponse.json({ cleared });
  }, OPTS);
}
