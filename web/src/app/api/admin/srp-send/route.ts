import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/adminAccess';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { ClusterNotebookCodedError, cancelSendPersonToSrp, getAdminPersonSend, sendPersonToSrp, settleSendPersonToSrp } from '@/lib/clusterNotebook';
import { SEND_REFUSALS } from '@/lib/srpSend';

// Admin → People not in SRP, "Push to SRP" (cluster-notebook #478): one person's send (who would go, what blocks it,
// the latest request), and send, cancel or settle it. The same rights as the card; cluster-notebook checks again.
export async function GET(req: NextRequest) {
  const cluster = req.nextUrl.searchParams.get('cluster') ?? '';
  const individualId = req.nextUrl.searchParams.get('individualId') ?? '';
  try {
    const admin = await requireAdmin(cluster);
    if (admin instanceof NextResponse) return admin;
    if (!cluster || !individualId) return NextResponse.json({ error: 'Missing cluster or person' }, { status: 400 });
    const person = await getAdminPersonSend(individualId);
    if (!person) return NextResponse.json({ error: 'Person not found.' }, { status: 404 });
    return NextResponse.json({ person });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}

const ACTIONS = { send: sendPersonToSrp, cancel: cancelSendPersonToSrp, settle: settleSendPersonToSrp } as const;

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const cluster = typeof body.cluster === 'string' ? body.cluster : '';
  const action = body.action as keyof typeof ACTIONS;
  try {
    const admin = await requireAdmin(cluster);
    if (admin instanceof NextResponse) return admin;
    if (!cluster || !body.individualId || !(action in ACTIONS)) return NextResponse.json({ error: 'Missing cluster, person or action' }, { status: 400 });
    return NextResponse.json({ send: await ACTIONS[action](String(body.individualId)) });
  } catch (e: unknown) {
    // A refusal: our words where we have them, else cluster-notebook's own (a blocker's message), with its code.
    if (e instanceof ClusterNotebookCodedError && e.code !== 'FORBIDDEN') {
      return NextResponse.json({ error: SEND_REFUSALS[e.code] ?? e.upstreamMessage, code: e.code }, { status: 409 });
    }
    return clusterNotebookErrorResponse(e, { forbidden: "You can't send this person to SRP." });
  }
}
