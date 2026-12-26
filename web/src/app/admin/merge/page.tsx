import { auth } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { signInUrl } from '@/lib/signInRecovery';
import MergeClient from '@/components/admin/MergeClient';
import { HeaderProvider } from '@/components/AppHeader';
import { getAdminClusters } from '@/lib/clusterNotebook';
import { lookupIsAdmin } from '@/lib/admin';

// ?keep=<id>: from "Merge with…" on a person (Q191), who starts as the one to keep. &remove=<id>: the other of a possible
// duplicate (#498).
export default async function MergePage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const { userId } = await auth();
  const { keep, remove } = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : null);

  if (!userId) {
    const q = new URLSearchParams(Object.entries({ keep: one(keep), remove: one(remove) }).filter((e): e is [string, string] => e[1] !== null));
    redirect(signInUrl(`/admin/merge${q.size ? `?${q}` : ''}`));
  }

  // Admin in the header: the same check as Home's (initial-data).
  const isAdmin = await lookupIsAdmin(getAdminClusters);
  return <HeaderProvider isAdmin={isAdmin}><MergeClient keepId={one(keep)} removeId={one(remove)} /></HeaderProvider>;
}
