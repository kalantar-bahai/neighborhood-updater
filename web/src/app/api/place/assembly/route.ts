import { NextResponse, type NextRequest } from 'next/server';
import { assemblyChange } from '@/lib/assembly';
import { changeAssembly } from '@/lib/clusterNotebook';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { requireSignedIn } from '@/lib/routeAuth';

// One change to a locality's Assembly (#496): its email or phone, a member and their offices, or a member removed.
// Who may make it is cluster-notebook's rule (Administrator, CSO and the Assembly's own members).
export async function POST(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const change = assemblyChange(await req.json().catch(() => null));
  if (!change) return NextResponse.json({ error: 'Missing or unknown change' }, { status: 400 });
  try {
    return NextResponse.json({ assembly: await changeAssembly(change) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
