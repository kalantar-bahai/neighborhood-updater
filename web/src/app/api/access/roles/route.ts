import { NextResponse } from 'next/server';
import { getAccessRoles } from '@/lib/clusterNotebook';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { requireSignedIn } from '@/lib/routeAuth';

// The role keys that grant access (cn #810): only these get the invite step (#673). Never a list of our own.
export async function GET() {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  try {
    return NextResponse.json({ roles: await getAccessRoles() });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
