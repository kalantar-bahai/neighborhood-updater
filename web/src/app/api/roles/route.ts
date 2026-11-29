import { NextResponse, type NextRequest } from 'next/server';
import { getAssignableRoleDetails } from '@/lib/clusterNotebook';
import { requireSignedIn, withPermission } from '@/lib/routeAuth';

// Backs the "manage access" card (ManageAccessCard.tsx) -- lists which roles the
// signed-in user may grant at this nucleus, each paired with its real
// PermissionSet so the card can describe what a role actually does.
export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const nucleus = req.nextUrl.searchParams.get('nucleus');
  if (!nucleus) return NextResponse.json({ error: 'Missing nucleus' }, { status: 400 });

  return withPermission(nucleus, 'assignRoles', async () => {
    const roles = await getAssignableRoleDetails(nucleus);
    return NextResponse.json({ roles });
  });
}
