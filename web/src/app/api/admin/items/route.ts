import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/adminAccess';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import {
  createItemDefinition, itemDefinitions, restoreItemDefinition, retireItemDefinition, updateItemDefinition, type ItemDefinitionInput,
} from '@/lib/clusterNotebook';

// Comment item definitions in one cluster (Admin page, Items card; stage 2a). The cluster is named on every call so
// the admin check is per cluster; cluster-notebook checks the definition's own cluster and the input itself.
export async function GET(req: NextRequest) {
  const cluster = req.nextUrl.searchParams.get('cluster') ?? '';
  try {
    const admin = await requireAdmin(cluster);
    if (admin instanceof NextResponse) return admin;
    if (!cluster) return NextResponse.json({ error: 'Missing cluster' }, { status: 400 });
    return NextResponse.json({ definitions: await itemDefinitions(cluster, true) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}

// UNKNOWN_ROLE is shared with granting a role, where it is worded for that.
const MESSAGES = { UNKNOWN_ROLE: "One of the roles isn't known." };
const isObject = (v: unknown): v is ItemDefinitionInput => typeof v === 'object' && v !== null && !Array.isArray(v);

export async function POST(req: NextRequest) {
  const { cluster, input } = await req.json().catch(() => ({}));
  try {
    const admin = await requireAdmin(cluster ? String(cluster) : '');
    if (admin instanceof NextResponse) return admin;
    if (!cluster || !isObject(input)) return NextResponse.json({ error: 'Missing cluster or item' }, { status: 400 });
    return NextResponse.json({ definition: await createItemDefinition(String(cluster), input) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e, { messages: MESSAGES });
  }
}

// { id, input }: change it (the whole definition). { id, action: 'retire' | 'restore' }.
export async function PATCH(req: NextRequest) {
  const { cluster, id, input, action } = await req.json().catch(() => ({}));
  try {
    const admin = await requireAdmin(cluster ? String(cluster) : '');
    if (admin instanceof NextResponse) return admin;
    if (!cluster || !id) return NextResponse.json({ error: 'Missing cluster or item' }, { status: 400 });
    if (action === 'retire') return NextResponse.json({ definition: await retireItemDefinition(String(id)) });
    if (action === 'restore') return NextResponse.json({ definition: await restoreItemDefinition(String(id)) });
    if (action !== undefined || !isObject(input)) return NextResponse.json({ error: 'Missing item' }, { status: 400 });
    return NextResponse.json({ definition: await updateItemDefinition(String(id), input) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e, { messages: MESSAGES });
  }
}
