import { NextResponse, type NextRequest } from 'next/server';
import { endRole, getAssignableRolesAt, getPlace, grantRole } from '@/lib/clusterNotebook';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { ASSIGNED_HERE } from '@/lib/place';
import { requireSignedIn } from '@/lib/routeAuth';

// A place's ABM and ABM Assistant (#496). Who may give or end one is cluster-notebook's rule; it refuses the rest.
const bad = (error: string) => NextResponse.json({ error }, { status: 400 });
const roleName = (role: unknown) => ASSIGNED_HERE.find(r => r.role === role)?.name;

// Which of the two the caller may give: an ABM serves a whole cluster, so it is asked of the cluster.
export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  const id = req.nextUrl.searchParams.get('id'), cluster = req.nextUrl.searchParams.get('cluster');
  if (!id || !cluster) return bad('Missing place');
  try {
    const [here, there] = await Promise.all([getAssignableRolesAt(id), getAssignableRolesAt(cluster)]);
    return NextResponse.json({ roles: ASSIGNED_HERE.filter(r => (r.atCluster ? there : here).some(g => g.role === r.name)).map(r => r.role) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  const { id, at, role, individualId } = await req.json().catch(() => ({}));
  const name = roleName(role);
  if (!id || !at || !name || !individualId) return bad('Missing person, role or place');
  try {
    await grantRole(String(individualId), name, String(at));
    return NextResponse.json({ place: await getPlace(String(id)) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}

export async function DELETE(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  const { id, roleId } = await req.json().catch(() => ({}));
  if (!id || !roleId) return bad('Missing role or place');
  try {
    await endRole(String(roleId));
    return NextResponse.json({ place: await getPlace(String(id)) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
