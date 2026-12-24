'use client';

import { PersonName } from '../PersonName';
import { useEffect, useRef, useState } from 'react';
import type { AdminPlace, HiddenPerson } from '@/lib/clusterNotebook';
import { adminRead, adminWrite } from '@/lib/apiClient';
import { moveTargets } from '@/lib/admin';
import { hideNote } from '@/lib/people';
import { householdMove, type HouseholdMove } from '@/lib/households';
import { HouseholdMoveNote } from '../HouseholdMoveNote';
import CollapsibleCard from '../CollapsibleCard';
import PlaceTree from './PlaceTree';
import ArchiveConfirm from './ArchiveConfirm';
import ArchiveRequestBox from '../ArchiveRequestBox';
import { archiveOpen, archiveView } from '@/lib/archiveInSrp';
import { useClusterList } from './useClusterList';
import { BLUE, BTN, SMALL_BTN } from './styles';
import { individualDisplayName } from '@kalantar-bahai/activity-ui';

// The inline "Move…" form for one row: pick a locality or setting, then Move.
type MoveForm = { key: string; places: AdminPlace[] | null; filter: string; place: AdminPlace | null };

const ARCHIVE_POLL_MS = 10_000;

// A person can be hidden in more than one nucleus, so a row is person + nucleus.
const rowKey = (h: HiddenPerson) => `${h.individual.id}|${h.nucleusName}`;

// People hidden from nuclei in one cluster. The card is keyed by cluster in AdminClient, so switching
// cluster remounts it.
export default function HiddenCard({ cluster }: { cluster: string }) {
  // Closed at first, as every Admin card (owner 2026-12-14); the count in the title is read anyway.
  const [open, setOpen] = useState(false);
  const { list: hidden, loadError, reload } = useClusterList<HiddenPerson>(
    `/api/admin/hidden?cluster=${encodeURIComponent(cluster)}`, 'hidden', "Couldn't load hidden people");
  // Busy and error are per row (keyed by rowKey), so a reply always clears and reports on its own row even if
  // another row was acted on meanwhile.
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [move, setMove] = useState<MoveForm | null>(null);
  const [busy, setBusy] = useState<Record<string, 'unhide' | 'move'>>({});
  // The row whose Archive… confirm is open (owner's Q172), and a note left after an archive (a login Clerk kept).
  const [archiving, setArchiving] = useState<string | null>(null);
  const [archivedNote, setArchivedNote] = useState('');

  // While someone in SRP is being archived (#362), re-read every 10 s so their row follows it.
  const anyOpen = !!hidden?.some(h => archiveOpen(h.archive));
  useEffect(() => {
    if (!anyOpen) return;
    const timer = setInterval(() => { void reload(); }, ARCHIVE_POLL_MS);
    return () => clearInterval(timer);
  }, [anyOpen, reload]);

  // Row whose Move form is open. A places reply for any other row (or after the form was closed) is dropped.
  const moveKey = useRef<string | null>(null);

  const setBusyFor = (key: string, what: 'unhide' | 'move' | null) =>
    setBusy(b => { const n = { ...b }; if (what) n[key] = what; else delete n[key]; return n; });
  const setErrorFor = (key: string, text: string) =>
    setRowErrors(e => { const n = { ...e }; if (text) n[key] = text; else delete n[key]; return n; });

  const unhide = async (h: HiddenPerson) => {
    const key = rowKey(h);
    if (busy[key]) return;
    setBusyFor(key, 'unhide'); setErrorFor(key, '');
    if (moveKey.current === key) { moveKey.current = null; setMove(null); }
    const { error: failure } = await adminWrite('/api/admin/hidden', 'POST',
      { cluster, individualId: h.individual.id, nucleusName: h.nucleusName }, "Couldn't unhide this person");
    if (failure) { setErrorFor(key, failure); setBusyFor(key, null); return; }
    await reload();
    setBusyFor(key, null);
  };

  const openMove = async (h: HiddenPerson) => {
    const key = rowKey(h);
    moveKey.current = key; setErrorFor(key, '');
    setMove({ key, places: null, filter: '', place: null });
    const { data, error } = await adminRead(`/api/admin/places?cluster=${encodeURIComponent(cluster)}`, "Couldn't load places");
    if (moveKey.current !== key) return;
    if (error) { setErrorFor(key, error); moveKey.current = null; setMove(null); return; }
    setMove(m => m && m.key === key ? { ...m, places: moveTargets(data.places) } : m);
  };

  const closeMove = () => { moveKey.current = null; setMove(null); setRowErrors({}); };

  const doMove = async (h: HiddenPerson) => {
    const key = rowKey(h);
    if (!move || move.key !== key || !move.place || busy[key]) return;
    const place = move.place;
    setErrorFor(key, ''); setBusyFor(key, 'move');
    // The route answers { error: string | null }; a non-null error is a refusal in words.
    const { error: failure } = await adminWrite('/api/admin/move', 'POST',
      { cluster, individualId: h.individual.id, locationId: place.id }, "Couldn't move this person");
    if (failure) { setErrorFor(key, failure); setBusyFor(key, null); return; }
    if (moveKey.current === key) { moveKey.current = null; setMove(null); }
    await reload();
    setBusyFor(key, null);
  };

  const moveLabel = (hm: HouseholdMove | null) => (hm ? `Move all ${hm.total} people` : 'Move');

  const moveView = (h: HiddenPerson, m: MoveForm, saving: boolean) => {
    const hm = householdMove(h.individual.household, h.individual.id);
    return (
    <div style={{ border: '1px solid #e2e8f0', borderRadius: 6, padding: 8, marginTop: 6, display: 'flex', flexDirection: 'column', gap: 8 }}>
      {!m.place ? (
        <PlaceTree places={m.places} filter={m.filter} onFilter={v => setMove(x => x && { ...x, filter: v })}
          onPick={place => setMove(x => x && { ...x, place })} />
      ) : (
        <div style={{ fontSize: 13 }}>
          Move to: <strong>{m.place.name}</strong>{' '}
          <button type="button" disabled={saving} onClick={() => setMove(x => x && { ...x, place: null })}
            style={SMALL_BTN}>Change</button>
        </div>
      )}
      {hm && <HouseholdMoveNote move={hm} name={individualDisplayName(h.individual)} />}
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" disabled={!m.place || saving} onClick={() => doMove(h)}
          style={{ ...BTN, ...BLUE, opacity: !m.place || saving ? 0.5 : 1 }}>
          {saving ? 'Moving…' : moveLabel(hm)}
        </button>
        <button type="button" disabled={saving} onClick={closeMove} style={BTN}>Cancel</button>
      </div>
    </div>
    );
  };

  return (
    <CollapsibleCard
      title={<>Hidden people{hidden ? ` (${hidden.length})` : ''}</>}
      open={open}
      onToggle={() => setOpen(o => !o)}
    >
      {loadError && <div style={{ color: '#c53030', fontSize: 13 }}>{loadError}</div>}
      {archivedNote && <div role="status" style={{ fontSize: 13, color: '#4a5568', marginBottom: 6 }}>{archivedNote}</div>}
      {!hidden && !loadError && <div style={{ fontSize: 12, color: '#718096' }}>Loading…</div>}
      {hidden && hidden.length === 0 && <div style={{ fontSize: 13, color: '#718096' }}>No one is hidden in this cluster.</div>}
      {hidden && hidden.map(h => {
        const key = rowKey(h);
        const rowBusy = !!busy[key];
        // Archive… only when cluster-notebook allows it (canArchive: false for someone in SRP until archiving in SRP is
        // switched on), and not while a request of theirs is under way or stopped; those show the request instead.
        const view = archiveView(h);
        return (
          <div key={key} style={{ padding: '8px 0', borderTop: '1px solid #edf2f7' }}>
            <div style={{ fontSize: 15, fontWeight: 600 }}><PersonName name={individualDisplayName(h.individual)} inSrp={h.individual.inSrp} /></div>
            <div style={{ fontSize: 13, color: '#4a5568' }}>from {h.nucleusName}</div>
            <div style={{ fontSize: 12, color: '#718096' }}>{hideNote(h.hide)}</div>
            <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
              <button type="button" disabled={rowBusy} onClick={() => unhide(h)} style={BTN}>{busy[key] === 'unhide' ? 'Unhiding…' : 'Unhide'}</button>
              <button type="button" disabled={rowBusy || move?.key === key} onClick={() => openMove(h)} style={BTN}>Move…</button>
              {view === 'offer' && (
                <button type="button" disabled={rowBusy || archiving === key} onClick={() => { closeMove(); setArchivedNote(''); setArchiving(key); }} style={BTN}>Archive…</button>
              )}
            </div>
            {view === 'offer' && archiving === key && (
              <ArchiveConfirm individualId={h.individual.id} name={individualDisplayName(h.individual)} household={h.individual.household} onCancel={() => setArchiving(null)}
                inSrp={h.individual.inSrp} effects={h.archiveEffects ?? null}
                onDone={note => { setArchiving(null); setArchivedNote(note ?? ''); void reload(); }}
                onStarted={() => { setArchiving(null); void reload(); }} />
            )}
            {h.archive && (view === 'progress' || view === 'stopped') && (
              <div style={{ marginTop: 6 }}>
                <ArchiveRequestBox archive={h.archive} stopped={view === 'stopped'} disabled={rowBusy} onRetry={async () => {
                  const { error } = await adminWrite('/api/person-archive', 'POST', { individualId: h.individual.id, name: individualDisplayName(h.individual) },
                    "Couldn't archive this person");
                  if (!error) await reload();
                  return error ?? null;
                }} />
              </div>
            )}
            {move?.key === key && moveView(h, move, busy[key] === 'move')}
            {rowErrors[key] && <div style={{ color: '#c53030', fontSize: 13, marginTop: 6 }}>{rowErrors[key]}</div>}
          </div>
        );
      })}
    </CollapsibleCard>
  );
}
