import { NextResponse, type NextRequest } from 'next/server';
import { clearCaution, setCaution } from '@/lib/clusterNotebook';
import { validateCaution } from '@/lib/caution';
import { requireSignedIn, withPermission } from '@/lib/routeAuth';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';

// A person's caution (stage 5), saved apart from Edit details' main Save. Only an Administrator or CSO of the person's
// cluster may set or clear one, which cluster-notebook checks; this route requires only that the caller can see the
// nucleus the person was opened from.
const OPTS = { errors: { forbidden: 'Only an Administrator or CSO can change a caution.', messages: { NOT_FOUND: 'Person not found.' } } };

// nucleus null: a person opened from Home's search (#220); cluster-notebook's check on the person is then the only one.
async function target(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const { nucleus = null, individualId } = body ?? {};
  if ((nucleus !== null && (typeof nucleus !== 'string' || !nucleus)) || typeof individualId !== 'string' || !individualId) return null;
  return { body, nucleus: nucleus as string | null, individualId: individualId as string };
}

async function within(nucleus: string | null, run: () => Promise<NextResponse>): Promise<NextResponse> {
  if (nucleus !== null) return withPermission(nucleus, 'read', run, OPTS);
  try {
    return await run();
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e, OPTS.errors);
  }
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

  return within(t.nucleus, async () => {
    const caution = await setCaution(t.individualId, warning.trim(), reason?.trim() || null);
    return NextResponse.json({ caution });
  });
}

export async function DELETE(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  const t = await target(req);
  if (!t) return NextResponse.json({ error: 'Missing parameter' }, { status: 400 });
  return within(t.nucleus, async () => {
    const cleared = await clearCaution(t.individualId);
    return NextResponse.json({ cleared });
  });
}
