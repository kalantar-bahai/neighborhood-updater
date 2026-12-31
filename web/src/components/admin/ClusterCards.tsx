'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { PossibleDuplicate, SrpDataWarning, SrpFailedCheck, SrpLeftOut, SrpUnreadablePerson } from '@/lib/clusterNotebook';
import { adminRead } from '@/lib/apiClient';
import RolesCard from './RolesCard';
import HiddenCard from './HiddenCard';
import NotInSrpCard from './NotInSrpCard';
import SrpLeftOutCard from './SrpLeftOutCard';
import PossibleDuplicatesCard from './PossibleDuplicatesCard';
import SrpUnreadableCard from './SrpUnreadableCard';
import SrpFailedChecksCard from './SrpFailedChecksCard';
import SrpDataWarningsCard from './SrpDataWarningsCard';
import { useClusterList } from './useClusterList';
import SrpMissingCard from './SrpMissingCard';
import SrpReadsCard from './SrpReadsCard';
import LogCard from './LogCard';
import AddressesCard from './AddressesCard';
import ItemsCard from './ItemsCard';
import ActivityLinksCard from './ActivityLinksCard';

// One cluster's Admin cards; keyed by cluster in AdminClient, so each cluster has its own. What SRP reads left out is
// kept here: its card shows it, and a finished read in the SRP reads card leads to it (#488).
export default function ClusterCards({ cluster, me, isAdministrator }: { cluster: string; me: { id: string } | null; isAdministrator: boolean }) {
  const [leftOut, setLeftOut] = useState<SrpLeftOut[] | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [openAt, setOpenAt] = useState<string[]>([]);
  const card = useRef<HTMLDivElement>(null);
  const readSeq = useRef(0);

  const load = useCallback(async () => {
    const seq = ++readSeq.current;
    const { data, error } = await adminRead(`/api/admin/srp-left-out?cluster=${encodeURIComponent(cluster)}`, "Couldn't load this list");
    if (seq !== readSeq.current) return;
    setError(error);
    if (!error) setLeftOut(data.records);
  }, [cluster]);
  // Read at the start, as the card is there only when something is left out.
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  // Administrators only: nobody else can merge (#498).
  const duplicates = useClusterList<PossibleDuplicate>(`/api/admin/possible-duplicates?cluster=${encodeURIComponent(cluster)}`, 'pairs', "Couldn't load this list", isAdministrator);
  // Administrators and the cluster's CSOs (#613): read at the start, as the card is there only when someone has some.
  // Anyone else gets an empty list from cluster-notebook, so the card isn't there.
  const unreadable = useClusterList<SrpUnreadablePerson>(`/api/admin/srp-unreadable?cluster=${encodeURIComponent(cluster)}`, 'people', "Couldn't load this list");
  // Same audience (#684, Q310): whose latest SRP check failed; read at the start, as the card is there only when someone has.
  const failedChecks = useClusterList<SrpFailedCheck>(`/api/admin/srp-failed-checks?cluster=${encodeURIComponent(cluster)}`, 'people', "Couldn't load this list");
  // And odd values found on their SRP records (#684 list 2), to be checked in SRP.
  const dataWarnings = useClusterList<SrpDataWarning>(`/api/admin/srp-data-warnings?cluster=${encodeURIComponent(cluster)}`, 'warnings', "Couldn't load this list");

  const toggle = () => {
    setOpen(!open);
    if (!open) void load();
  };
  const toggleLocality = (locality: string) => setOpenAt(at => at.includes(locality) ? at.filter(l => l !== locality) : [...at, locality]);
  const show = (locality: string) => {
    setOpen(true);
    setOpenAt(at => [...new Set([...at, locality])]);
    card.current?.scrollIntoView({ block: 'start' });
  };

  return (
    <>
      <RolesCard cluster={cluster} me={me} />
      <ItemsCard cluster={cluster} />
      <AddressesCard cluster={cluster} />
      <HiddenCard cluster={cluster} />
      <NotInSrpCard cluster={cluster} />
      <SrpMissingCard cluster={cluster} />
      <SrpLeftOutCard ref={card} list={leftOut} error={error} onRetry={() => void load()} open={open} onToggle={toggle} openAt={openAt} onToggleLocality={toggleLocality} />
      <SrpFailedChecksCard cluster={cluster} list={failedChecks.list} error={failedChecks.loadError} onReload={failedChecks.reload} />
      <SrpDataWarningsCard list={dataWarnings.list} error={dataWarnings.loadError} onReload={dataWarnings.reload} />
      {isAdministrator && <PossibleDuplicatesCard list={duplicates.list} error={duplicates.loadError} onReload={() => void duplicates.reload()} />}
      <SrpUnreadableCard list={unreadable.list} error={unreadable.loadError} onReload={() => void unreadable.reload()} />
      <ActivityLinksCard cluster={cluster} />
      {/* A CSO can use nothing on it: cluster-notebook gives reads to Administrators only (coordinator 2026-12-19). */}
      {isAdministrator && <SrpReadsCard cluster={cluster} leftOutAt={[...new Set((leftOut ?? []).map(r => r.locality))]} onShowLeftOut={show} onReadDone={() => { void load(); void duplicates.reload(); }} />}
      <LogCard cluster={cluster} />
    </>
  );
}
