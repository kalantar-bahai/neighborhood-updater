'use client';

import { useRef, useState } from 'react';
import type { AdminPerson, PersonSummary, SrpPersonSend } from '@/lib/clusterNotebook';
import { addedNote } from '@/lib/srpSend';
import { PersonPopup } from '../PersonPopup';
import { adminRead, adminWrite } from '@/lib/apiClient';
import { adminPersonTags, createdNote, deletePersonConfirm, deleteRefusalText, findPeople, srpStatusLabel } from '@/lib/admin';
import { revealOnOpen } from '@/lib/reveal';
import { PersonStatusDot } from '../SrpBadge';
import CollapsibleCard from '../CollapsibleCard';
import { PeopleListBar, PeopleListCount, PeopleListScroll } from '../people/PeopleList';
import ArchiveConfirm from './ArchiveConfirm';
import { ICON_SVG, IconButton, PersonIconRow } from './RowIcons';
import { useOpenPerson } from './useOpenPerson';
import SrpSendPanel from './SrpSendPanel';
import { ROW_BTN, SMALL_ACTION, SMALL_DANGER, TAG } from './styles';
import { individualDisplayName } from '@kalantar-bahai/activity-ui';

const ARCHIVE = <svg {...ICON_SVG}><rect x="3" y="4" width="18" height="5" rx="1" /><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9" /><path d="M10 13h4" /></svg>;
const DELETE = <svg {...ICON_SVG}><path d="M4 7h16" /><path d="M9 7V4h6v3" /><path d="M6 7l1 13h10l1-13" /><path d="M10 11v6M14 11v6" /></svg>;
// Push to SRP (cluster-notebook #478; named so since #674): an arrow into the cloud.
const TO_SRP = <svg {...ICON_SVG}><path d="M7 18a4 4 0 0 1-.5-8 6 6 0 0 1 11.6 1.5A3.5 3.5 0 0 1 17.5 18" /><path d="M12 12v7" /><path d="m9 15 3-3 3 3" /></svg>;
const SORTS = [{ key: 'name', label: 'By name' }, { key: 'newest', label: 'Newest first' }];

// People placed in one cluster who have no SRP link (Admin → People not in SRP). Owner 2026-12-14: a compact list like
// the others, with search and icons, and everyone in it (a cap of 20 hid the people being looked for). Each row: the
// name with its SRP status dot, where they are, and Push to SRP, Archive and Delete at the right. A tap on the name opens them in
// place (as on Roles), with when they were added, their tags, and why they can't be deleted. A review list, not a
// daily task: closed at first, read on opening. Keyed by cluster in AdminClient.
export default function NotInSrpCard({ cluster }: { cluster: string }) {
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState<AdminPerson[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'name' | 'newest'>('name');
  // The inline Delete confirm (one row at a time), the row being deleted, and per-row refusals.
  const [confirming, setConfirming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  // The row whose Archive confirm is open (owner's Q172).
  const [archiving, setArchiving] = useState<string | null>(null);
  const [archivedNote, setArchivedNote] = useState('');
  // The row whose Push to SRP step is open (owner 2026-12-14): what stands in the way, or the confirm, then progress.
  const [sending, setSending] = useState<string | null>(null);
  // Once someone is added they leave the list, so a line above it says so, with what SRP shows differently (the owner
  // checks the first against SRP). looking: a name in that line, opened.
  const [added, setAdded] = useState<ReturnType<typeof addedNote>>(null);
  const [looking, setLooking] = useState<PersonSummary | null>(null);
  const finished = (send: SrpPersonSend) => { const n = addedNote(send); if (n) setAdded(n); };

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
  const opened = useOpenPerson(cluster, () => void load());

  const toggle = () => {
    const next = !open;
    setOpen(next);
    // Every open re-reads, in the click, not in an effect. Old rows stay until the new read lands.
    if (next) void load();
  };

  const clearError = (id: string) => setRowErrors(e => { const n = { ...e }; delete n[id]; return n; });
  const remove = async (id: string) => {
    if (deleting) return;
    setDeleting(id);
    clearError(id);
    const { error } = await adminWrite('/api/admin/not-in-srp', 'DELETE', { cluster, individualId: id }, "Couldn't delete this person");
    if (error) setRowErrors(e => ({ ...e, [id]: error }));
    else { setConfirming(null); await load(); }
    setDeleting(null);
  };

  // A filter or the search changing closes an open person the same way as their name does (asking first).
  const guarded = <T,>(set: (v: T) => void) => (v: T) => { if (opened.leave()) set(v); };
  const shown = people ? findPeople(people, search, sort) : [];
  const openId = opened.person && shown.some(p => p.individual.id === opened.person!.individual.id) ? opened.person.individual.id : null;
  const title = people ? `People not in SRP (${people.length})` : 'People not in SRP';

  // The row's dot (red, yellow), the same in the opened person's header; its words are its hover and accessible label.
  const statusDot = (p: AdminPerson) => p.srpStatus && <PersonStatusDot status={p.srpStatus} label={srpStatusLabel(p.srpStatus, p.srpStatusReason)} />;

  // What the list knows about them, at the top of their opened panel: readable on a phone, where there is no hover.
  const about = (p: AdminPerson) => {
    const note = createdNote(p);
    const tags = adminPersonTags(p);
    return (
      <div className="pd-section" style={{ gap: 4 }}>
        {note && <div style={{ fontSize: 13, color: '#4a5568' }}>{note}</div>}
        {tags.length > 0 && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{tags.map(t => <span key={t} style={TAG}>{t}</span>)}</div>}
        {p.deleteRefusal && <div style={{ fontSize: 13, color: '#718096' }}>{deleteRefusalText(p.deleteRefusal)}</div>}
        <SrpSendPanel cluster={cluster} individualId={p.individual.id} mode="state" onChanged={() => void load()} onFinished={finished} />
      </div>
    );
  };

  const row = (p: AdminPerson) => {
    const id = p.individual.id;
    const name = individualDisplayName(p.individual);
    const [question, detail] = deletePersonConfirm(name);
    const busy = deleting === id;
    const canDelete = p.deleteRefusal === null && !deleting;
    return (
      <>
        <PersonIconRow onOpen={() => opened.open(p.individual)}
          name={<>{name}{statusDot(p)}</>}
          after={p.placePath.at(-1)}
          icons={<>
            {/* Always tappable: when they can't be sent yet, the tap says why. */}
            <IconButton icon={TO_SRP} label={`Push ${name} to SRP`} tip="Push to SRP" enabled={!deleting && sending !== id}
              onClick={() => { setConfirming(null); setArchiving(null); setSending(id); }} />
            <IconButton icon={ARCHIVE} label={`Archive ${name}`} tip="Archive" enabled={!deleting && archiving !== id}
              onClick={() => { setConfirming(null); setSending(null); setArchivedNote(''); setArchiving(id); }} />
            <IconButton icon={DELETE} label={`Delete ${name}`} danger enabled={canDelete && confirming !== id}
              tip={p.deleteRefusal ? deleteRefusalText(p.deleteRefusal) : 'Delete'}
              onClick={() => { clearError(id); setArchiving(null); setSending(null); setConfirming(id); }} />
          </>} />
        {confirming === id && p.deleteRefusal === null && (
          <div ref={revealOnOpen} style={{ marginTop: 4, padding: 10, border: '1px solid #fed7d7', borderRadius: 6, background: '#fff5f5', display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14 }}>
            <div style={{ fontWeight: 600 }}>{question}</div>
            <div style={{ fontSize: 13, color: '#4a5568' }}>{detail}</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" disabled={busy} onClick={() => setConfirming(null)} style={SMALL_ACTION}>Cancel</button>
              <button type="button" disabled={busy} onClick={() => void remove(id)} style={{ ...SMALL_DANGER, opacity: busy ? 0.5 : 1 }}>{busy ? 'Deleting…' : 'Delete'}</button>
            </div>
          </div>
        )}
        {sending === id && <SrpSendPanel cluster={cluster} individualId={id} mode="step" onChanged={() => void load()} onClose={() => setSending(null)} onFinished={finished} />}
        {archiving === id && (
          <ArchiveConfirm compact individualId={id} name={name} household={p.individual.household} onCancel={() => setArchiving(null)}
            onDone={note => { setArchiving(null); setArchivedNote(note ?? ''); void load(); }} />
        )}
        {rowErrors[id] && <div style={{ color: '#c53030', fontSize: 13 }}>{rowErrors[id]}</div>}
      </>
    );
  };

  return (
    <CollapsibleCard title={title} open={open} onToggle={toggle}>
      {loadError && (
        <div style={{ color: '#c53030', fontSize: 13, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>{loadError}</span>
          {!people && <button type="button" onClick={() => void load()} style={ROW_BTN}>Try again</button>}
        </div>
      )}
      {archivedNote && <div role="status" style={{ fontSize: 13, color: '#4a5568', marginBottom: 6 }}>{archivedNote}</div>}
      {added && (
        <div role="status" style={{ fontSize: 13, color: '#4a5568', marginBottom: 6, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span>{added.text}</span>
          {added.mismatches.map(m => (
            <span key={m.person.id}>
              <button type="button" onClick={() => setLooking(m.person)} style={{ background: 'none', border: 'none', padding: 0, color: '#2b6cb0', fontSize: 13, cursor: 'pointer' }}>{individualDisplayName(m.person)}</button>: {m.text}
            </span>
          ))}
        </div>
      )}
      {looking && <PersonPopup person={{ id: looking.id, name: individualDisplayName(looking), nucleus: null, householdSize: 1, inSrp: true }} onClose={() => setLooking(null)} />}
      {!people && !loadError && <div style={{ fontSize: 12, color: '#718096' }}>Loading…</div>}
      {people && people.length === 0 && <div style={{ fontSize: 13, color: '#718096' }}>No one here is missing from SRP.</div>}
      {people && people.length > 0 && (
        <>
          <PeopleListBar search={search} onSearch={guarded(setSearch)} searchLabel="Search names or places"
            filters={[{ label: 'Sort people', value: sort, options: SORTS, onChange: guarded((v: string) => setSort(v as 'name' | 'newest')) }]} />
          <PeopleListScroll openKey={openId} openReady={opened.ready}>
            {shown.map(p => (
              <div key={p.individual.id} data-list-open={openId === p.individual.id ? '' : undefined} style={{ borderBottom: '1px solid #f7fafc', padding: '2px 0' }}>
                {openId === p.individual.id ? opened.panel(about(p), statusDot(p)) : row(p)}
              </div>
            ))}
            {shown.length === 0 && <div style={{ fontSize: 13, color: '#718096' }}>No matches.</div>}
          </PeopleListScroll>
          <PeopleListCount>{shown.length === people.length ? `${people.length} people` : `${shown.length} of ${people.length} people`}</PeopleListCount>
        </>
      )}
    </CollapsibleCard>
  );
}
