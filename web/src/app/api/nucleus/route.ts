import { NextResponse, type NextRequest } from 'next/server';
import { getRowData, saveRowData, createRowData, deleteRowData, CodedError } from '@/lib/data';
import { getNucleusFields } from '@/lib/clusterNotebook';
import { requireSignedIn, withPermission } from '@/lib/routeAuth';

export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const name = req.nextUrl.searchParams.get('name');
  if (!name) return NextResponse.json({ error: 'Missing name' }, { status: 400 });

  return withPermission(name, 'read', async () => {
    const data = await getRowData(name);
    if (!data) return NextResponse.json({ error: `Not found: ${name}` }, { status: 404 });
    return NextResponse.json(data);
  });
}

export async function POST(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const { name, formData } = await req.json();
  if (!name) return NextResponse.json({ error: 'Missing name' }, { status: 400 });
  if (!formData || typeof formData !== 'object') {
    return NextResponse.json({ error: 'Missing formData' }, { status: 400 });
  }

  return withPermission(name, 'write', async (permissions) => {
    // Strip identity-changing fields unless caller has canChangeIdentity (defense-in-depth)
    if (!permissions.canChangeIdentity) {
      delete formData.identity;
      delete formData.locality;
      delete formData.stage;
      delete formData.auxBoard;
    }

    const result = await saveRowData(name, formData);
    return NextResponse.json(result);
  });
}

export async function DELETE(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const name = req.nextUrl.searchParams.get('name');
  if (!name) return NextResponse.json({ error: 'Missing name' }, { status: 400 });

  return withPermission(name, 'delete', async () => {
    const deleted = await deleteRowData(name);
    if (!deleted) return NextResponse.json({ error: `Not found: ${name}` }, { status: 404 });
    // Confirmed with cluster-notebook 2026-11-16: deleteNucleus on a nucleus in SRP is queued
    // and returns true; the nucleus stays visible until SRP accepts.
    const stillThere = await getNucleusFields(name);
    return NextResponse.json({ success: true, queued: stillThere !== null });
  });
}

export async function PUT(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;

  const { formData } = await req.json();
  const d = formData as { identity?: { cluster?: string } } | undefined;
  const clusterName = (d?.identity?.cluster || '').trim();
  if (!clusterName) return NextResponse.json({ error: 'Missing cluster' }, { status: 400 });

  return withPermission(clusterName, 'createNucleus', async () => {
    try {
      const result = await createRowData(formData);
      return NextResponse.json(result);
    } catch (e: unknown) {
      if (e instanceof CodedError && e.code === 'BAD_CLUSTER') {
        return NextResponse.json({ error: e.message }, { status: 400 });
      }
      throw e;
    }
  });
}
