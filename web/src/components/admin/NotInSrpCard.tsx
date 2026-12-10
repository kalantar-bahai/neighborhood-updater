'use client';

import { useRef, useState } from 'react';
import type { AdminPerson } from '@/lib/clusterNotebook';
import { adminRead, adminWrite } from '@/lib/apiClient';
import { adminPersonLine, adminPersonTags, createdNote, deletePersonConfirm, deleteRefusalText, findPeople, srpStatusLabel } from '@/lib/admin';
import { individualDisplayName } from '@/lib/personName';
import { revealOnOpen } from '@/lib/reveal';
import { PersonStatusDot } from '../SrpBadge';
import CollapsibleCard from '../CollapsibleCard';
import ArchiveConfirm from './ArchiveConfirm';
import { INPUT, ROW_BTN, TAG } from './styles';

const DANGER: React.CSSProperties = { ...ROW_BTN, background: '#c53030', color: 'white', border: '1px solid #c53030' };

const SHOWN = 20;

// People placed in one cluster who have no SRP link (spec: admin page, People not in SRP card). A review list, not a
// daily task, so the card starts collapsed and reads on first open. Keyed by cluster in AdminClient.
// Each row has an SRP status dot; someone cluster-notebook says may be deleted now gets Delete… (#290, owner's Q87),
// every other row says why not.
export default function NotInSrpCard({ cluster }: { cluster: string }) {
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState<AdminPerson[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  // The inline "Delete…" confirm (one row at a time), the row being deleted, and per-row refusals.
  const [confirming, setConfirming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  // The row whose Archive… confirm is open (owner's Q172): archive is offered beside Delete…, and to everyone listed.
  const [archiving, setArchiving] = useState<string | null>(null);
  const [archivedNote, setArchivedNote] = useState('');

  // Latest read; an older read never overwrites a newer one.
  const readSeq = useRef(0);

  const load = async () => {
    const seq = ++readSeq.current;
    setLoadError('');
    const { data, error } = await adminRead(`/api/admin/not-in-srp?cluster=${encodeURIComponent(cluster)}`, "Couldn't load this list");
    if (seq !== readSeq.current) return;
    if (error) { setLoadError(error); return; }
    setPeople(data.people);
  };

  const toggle = () => {
    const next = !open;
    setOpen(next);
    // Every open re-reads, in the click, not in an effect. Old rows stay until the new read lands.
    if (next) void load();
  };

  const remove = async (id: string) => {
    if (deleting) return;
    setDeleting(id);
    setRowErrors(e => { const n = { ...e }; delete n[id]; return n; });
    const { error } = await adminWrite('/api/admin/not-in-srp', 'DELETE', { cluster, individualId: id }, "Couldn't delete this person");
    if (error) setRowErrors(e => ({ ...e, [id]: error }));
    else { setConfirming(null); await load(); }
    setDeleting(null);
  };

  const found = people && people.length > 0 ? findPeople(people, search, SHOWN) : null;
  const title = people ? `People not in SRP (${people.length})` : 'People not in SRP';

  return (
    <CollapsibleCard
      title={title}
      open={open}
      onToggle={toggle}
    >
      {loadError && (
        <div style={{ color: '#c53030', fontSize: 13, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>{loadError}</span>
          {!people && <button type="button" onClick={() => void load()} style={ROW_BTN}>Try again</button>}
        </div>
      )}
      {archivedNote && <div role="status" style={{ fontSize: 13, color: '#4a5568', marginBottom: 6 }}>{archivedNote}</div>}
      {!people && !loadError && <div style={{ fontSize: 12, color: '#718096' }}>Loading…</div>}
      {people && people.length === 0 && <div style={{ fontSize: 13, color: '#718096' }}>No one here is missing from SRP.</div>}
      {people && people.length > 0 && (
        <input type="search" value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search by name or place…" aria-label="Search people not in SRP" style={{ ...INPUT, marginBottom: 6 }} />
      )}
      {found && found.matched === 0 && <div style={{ fontSize: 13, color: '#718096' }}>No one matches.</div>}
      {found && found.matched > found.shown.length && (
        <div style={{ fontSize: 12, color: '#718096' }}>Showing {found.shown.length} of {found.matched}. Search to find others.</div>
      )}
      {found && found.shown.map(p => {
        const id = p.individual.id;
        const note = createdNote(p);
        const [question, detail] = deletePersonConfirm(individualDisplayName(p.individual));
        const busy = deleting === id;
        return (
          <div key={id} style={{ padding: '8px 0', borderTop: '1px solid #edf2f7', fontSize: 14, display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
            <span>{adminPersonLine(p)}{p.srpStatus && <PersonStatusDot status={p.srpStatus} label={srpStatusLabel(p.srpStatus, p.srpStatusReason)} />}</span>
            {adminPersonTags(p).map(t => <span key={t} style={TAG}>{t}</span>)}
            {note && <div style={{ width: '100%', fontSize: 12, color: '#718096' }}>{note}</div>}
            {p.deleteRefusal ? (
              <div style={{ width: '100%', fontSize: 12, color: '#718096' }}>{deleteRefusalText(p.deleteRefusal)}</div>
            ) : p.deleteRefusal === null && confirming === id ? (
              <div ref={revealOnOpen} style={{ width: '100%', marginTop: 4, padding: 10, border: '1px solid #fed7d7', borderRadius: 6, background: '#fff5f5', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ fontWeight: 600 }}>{question}</div>
                <div style={{ fontSize: 13, color: '#4a5568' }}>{detail}</div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" disabled={busy} onClick={() => setConfirming(null)} style={ROW_BTN}>Cancel</button>
                  <button type="button" disabled={busy} onClick={() => void remove(id)} style={{ ...DANGER, opacity: busy ? 0.5 : 1 }}>{busy ? 'Deleting…' : 'Delete'}</button>
                </div>
              </div>
            ) : p.deleteRefusal === null ? (
              <div>
                <button type="button" disabled={!!deleting} onClick={() => { setRowErrors(e => { const n = { ...e }; delete n[id]; return n; }); setArchiving(null); setConfirming(id); }} style={ROW_BTN}>Delete…</button>
              </div>
            ) : null}
            {archiving === id ? (
              <ArchiveConfirm individualId={id} name={individualDisplayName(p.individual)} household={p.individual.household} onCancel={() => setArchiving(null)}
                onDone={note => { setArchiving(null); setArchivedNote(note ?? ''); void load(); }} />
            ) : confirming !== id && (
              // Beside Delete… when that is offered.
              <div>
                <button type="button" disabled={!!deleting} onClick={() => { setConfirming(null); setArchivedNote(''); setArchiving(id); }} style={ROW_BTN}>Archive…</button>
              </div>
            )}
            {rowErrors[id] && <div style={{ width: '100%', color: '#c53030', fontSize: 13 }}>{rowErrors[id]}</div>}
          </div>
        );
      })}
    </CollapsibleCard>
  );
}
