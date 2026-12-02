import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/adminAccess';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { addressAliases, mergeAddressNames, unmergeAddressNames, type AddressNameKind } from '@/lib/clusterNotebook';

// Merged street and building spellings in one cluster (Admin page, Addresses card; stage 4b). A merge changes grouping
// and suggestions only, never an address.
const KINDS: AddressNameKind[] = ['STREET', 'BUILDING'];
const isKind = (v: unknown): v is AddressNameKind => KINDS.includes(v as AddressNameKind);
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export async function GET(req: NextRequest) {
  const cluster = req.nextUrl.searchParams.get('cluster') ?? '';
  try {
    const admin = await requireAdmin(cluster);
    if (admin instanceof NextResponse) return admin;
    if (!cluster) return NextResponse.json({ error: 'Missing cluster' }, { status: 400 });
    return NextResponse.json({ aliases: await addressAliases(cluster) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  const { cluster, kind, alias, name } = await req.json().catch(() => ({}));
  try {
    const admin = await requireAdmin(cluster ? String(cluster) : '');
    if (admin instanceof NextResponse) return admin;
    if (!cluster || !isKind(kind) || !text(alias) || !text(name)) return NextResponse.json({ error: 'Enter both names.' }, { status: 400 });
    return NextResponse.json({ alias: await mergeAddressNames(String(cluster), kind, text(alias), text(name)) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}

export async function DELETE(req: NextRequest) {
  const { cluster, kind, alias } = await req.json().catch(() => ({}));
  try {
    const admin = await requireAdmin(cluster ? String(cluster) : '');
    if (admin instanceof NextResponse) return admin;
    if (!cluster || !isKind(kind) || !text(alias)) return NextResponse.json({ error: 'Missing merge' }, { status: 400 });
    return NextResponse.json({ removed: await unmergeAddressNames(String(cluster), kind, text(alias)) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
