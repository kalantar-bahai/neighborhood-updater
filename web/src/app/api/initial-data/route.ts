import { NextResponse } from 'next/server';
import { srpStateFor } from '@/lib/srp';
import { getCurrentUserEmail } from '@/lib/clerkUser';
import { activitiesFromClusterNotebook } from '@/lib/data';
import { getAdminClusters, getAllNuclei, getClusters } from '@/lib/clusterNotebook';
import { lookupIsAdmin } from '@/lib/admin';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { requireSignedIn } from '@/lib/routeAuth';
import { localityIdOf } from '@/lib/createPreset';
import { serverTimer } from '@/lib/serverTiming';

function n(v: string) { return parseInt(v || '0', 10) || 0; }
function norm(s: string) { return (s || '').toLowerCase().trim(); }

// No arguments -- this route never reads anything from the request itself. Server-Timing says where the time went
// (#179); the three reads run side by side.
export async function GET() {
  const timer = serverTimer();
  const signedOut = await timer.time('auth', requireSignedIn);
  if (signedOut) return signedOut;

  try {
    // The email (shown under the title, and in the not-authorized message) is looked up alongside the reads, not
    // before them: the lookup can be slow (getCurrentUserEmail gives up after 5 s).
    const [email, clusterNotebookNuclei, clusters, isAdmin] = await Promise.all([
      timer.time('email', getCurrentUserEmail),
      timer.time('nuclei', getAllNuclei), timer.time('clusters', getClusters), timer.time('admin', () => lookupIsAdmin(getAdminClusters)),
    ]);

    const readableNuclei = clusterNotebookNuclei.filter(cn => cn.myPermissions.canRead);
    // Clusters this user can actually create a nucleus under -- drives both whether
    // "+Add nucleus" shows at all (AppClient.tsx) and which clusters
    // CreateNucleusModal's dropdown offers, so the UI and the PUT route's own
    // enforcement agree by construction. Confirmed with cluster-notebook 2026-10-05:
    // this is the same computation as their per-entity myPermissions(entityName:)
    // check (a test on their side pins the two equal), not an approximation of it --
    // and replaces the old, wrong isAdministrator-based gate, which hid this
    // capability from anyone who wasn't also a global Administrator.
    const createableClusterNames = clusters
      .filter(c => c.myPermissions.createableEntityTypes.includes('nucleus'))
      .map(c => c.name);

    if (readableNuclei.length === 0 && createableClusterNames.length === 0) {
      return NextResponse.json(
        { error: `Access denied. Your account${email ? ` (${email})` : ''} is not authorized.` },
        { status: 403 }
      );
    }

    const permissions: Record<string, import('@/lib/access').PermissionSet> = {};
    const authorizedRows = readableNuclei.map(cn => {
      permissions[norm(cn.name)] = cn.myPermissions;
      const acts = Object.values(activitiesFromClusterNotebook(cn));
      return {
        id:            cn.id,
        nucleus:       cn.name,
        parentNucleus: cn.parentName ?? '',
        grouping:      cn.cluster.groupOfClusters ?? '',
        cluster:       cn.cluster.name,
        locality:      cn.locality ?? '',
        localityId:    localityIdOf(cn.location),
        nucleusType:   cn.nucleusType ?? '',
        srpAction:     cn.srpAction?.action ?? null,
        srpState:      srpStateFor(cn.nucleusType ?? '', cn.inSrp, cn.srpAction ?? null, cn.location?.type),
        stage:         cn.stage ?? '',
        totalAct:  acts.reduce((s, a) => s + n(a.act),  0),
        totalPart: acts.reduce((s, a) => s + n(a.part), 0),
        totalFof:  acts.reduce((s, a) => s + n(a.fof),  0),
      };
    });

    const res = NextResponse.json({
      access: { permissions },
      rows: authorizedRows,
      email,
      clusterNames: createableClusterNames,
      // Drives the home page's "Admin" link: Administrator or CSO of some cluster.
      isAdmin,
    });
    res.headers.set('Server-Timing', timer.header());
    return res;
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
