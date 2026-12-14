import { useRef, useState } from 'react';
import type { PersonSummary } from '@/lib/clusterNotebook';
import AdminPersonPanel, { type PanelTrack } from './AdminPersonPanel';

// One person open in an Admin list, in place of their row (Roles, People not in SRP). Closing them any way at all
// (their name, another person, a filter or the search) asks first about a note typed and not saved, and calls
// onChanged if anything changed while they were open, so the list is read again. leave() false: they stay open.
// top: just added, shown above the list. ready: their details are in, so the list stops aligning them.
export function useOpenPerson(cluster: string, onChanged: () => void) {
  const [person, setPerson] = useState<{ individual: PersonSummary; top: boolean; isNew: boolean; seq: number } | null>(null);
  const track = useRef<PanelTrack>({ changed: false, dirty: false });
  const [loadedSeq, setLoadedSeq] = useState<number | null>(null);

  const leave = (): boolean => {
    if (!person) return true;
    if (track.current.dirty && !window.confirm('Discard your changes?')) return false;
    const changed = track.current.changed;
    track.current = { changed: false, dirty: false };
    setPerson(null);
    if (changed) onChanged();
    return true;
  };
  const open = (individual: PersonSummary, isNew = false) => {
    if (person?.individual.id === individual.id && !isNew) return;
    if (!leave()) return;
    track.current = { changed: isNew, dirty: false };
    setPerson(x => ({ individual, top: isNew, isNew, seq: (x?.seq ?? 0) + 1 }));
    if (isNew) onChanged();
  };
  // extra: the list's own lines about them, at the top of the panel. dot: the list's own status dot for its header.
  const panel = (extra?: React.ReactNode, dot?: React.ReactNode) => person && (
    <AdminPersonPanel key={`${person.individual.id}:${person.seq}`} cluster={cluster} person={person} isNew={person.isNew} extra={extra} dot={dot}
      onTrack={t => { track.current = t; }} onLoaded={() => setLoadedSeq(person.seq)}
      onClose={changed => { track.current = { changed: false, dirty: false }; setPerson(null); if (changed) onChanged(); }} />
  );
  return { person, open, leave, panel, ready: Boolean(person) && loadedSeq === person?.seq };
}
