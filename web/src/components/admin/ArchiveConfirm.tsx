'use client';

import { useState } from 'react';
import type { ArchiveEffects, ContactHousehold, PersonArchive } from '@/lib/clusterNotebook';
import { archiveInSrpConfirm } from '@/lib/archiveInSrp';
import { adminWrite } from '@/lib/apiClient';
import { archiveConfirm, archiveDoneNote, newContactChoices } from '@/lib/archive';
import { revealOnOpen } from '@/lib/reveal';
import { NewContactPicker } from '../NewContactPicker';
import { ROW_BTN, SMALL_ACTION, SMALL_DANGER } from './styles';

const DANGER: React.CSSProperties = { ...ROW_BTN, background: '#c53030', color: 'white', border: '1px solid #c53030' };

// The inline Archive… confirm on an Admin row (Hidden people, People not in SRP; owner's Q172). The same words as in
// Edit details. When the person is their family's contact, a new contact is picked first and set by the same request.
// onDone gets a note worth showing after the row is gone (a login Clerk kept), or null.
// Someone in SRP (#362; the Hidden people rows): the confirm says what happens at once, only what applies (effects),
// and what follows; the request runs in steps, so onStarted re-reads the list to show it instead of onDone.
export default function ArchiveConfirm({ individualId, name, household, inSrp = false, effects = null, onDone, onStarted, onCancel, compact = false }: {
  individualId: string; name: string; household: ContactHousehold | null | undefined;
  // Small buttons (People not in SRP, owner 2026-12-14); Hidden people keeps its own.
  compact?: boolean;
  inSrp?: boolean; effects?: ArchiveEffects | null;
  onDone: (note: string | null) => void; onStarted?: () => void; onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [newContact, setNewContact] = useState<string | null>(null);
  const srp = inSrp && effects ? archiveInSrpConfirm(name, effects) : null;
  const [question, detail] = srp ? [srp.question, srp.then] : archiveConfirm(name);
  const choices = newContactChoices(individualId, household);
  const ready = !choices || newContact !== null;

  const send = async () => {
    if (busy || !ready) return;
    setBusy(true); setFailure('');
    const body = { individualId, name, ...(choices && household && newContact ? { newContact: { householdId: household.id, individualId: newContact } } : {}) };
    const { data, error } = await adminWrite('/api/person-archive', 'POST', body, "Couldn't archive this person");
    setBusy(false);
    if (error) { setFailure(error); return; }
    const archive = data.archive as PersonArchive;
    if (archive.status === 'DONE') onDone(archiveDoneNote(archive.code));
    else if (onStarted) onStarted();
    else setFailure(archive.status === 'FAILED' ? (archive.message ?? "This didn't finish.") : 'Requested. It finishes once SRP has it.');
  };

  return (
    <div ref={revealOnOpen} style={{ width: '100%', boxSizing: 'border-box', marginTop: 6, padding: 10, border: '1px solid #fed7d7', borderRadius: 6, background: '#fff5f5', display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ fontWeight: 600, fontSize: 14 }}>{question}</div>
      {srp?.now && <div style={{ fontSize: 13, color: '#4a5568' }}>{srp.now}</div>}
      <div style={{ fontSize: 13, color: '#4a5568' }}>{detail}</div>
      {choices && <NewContactPicker name={name} choices={choices} value={newContact} disabled={busy} onChange={setNewContact} />}
      {failure && <div role="alert" style={{ color: '#c53030', fontSize: 13 }}>{failure}</div>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" disabled={busy} onClick={onCancel} style={compact ? SMALL_ACTION : ROW_BTN}>Cancel</button>
        <button type="button" disabled={busy || !ready} onClick={() => void send()} style={{ ...(compact ? SMALL_DANGER : DANGER), opacity: busy || !ready ? 0.5 : 1 }}>{busy ? 'Archiving…' : 'Archive'}</button>
      </div>
    </div>
  );
}
