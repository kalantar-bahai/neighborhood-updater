'use client';

import { useState } from 'react';
import type { ContactHousehold, PersonArchive } from '@/lib/clusterNotebook';
import { adminWrite } from '@/lib/apiClient';
import { archiveConfirm, archiveDoneNote, newContactChoices } from '@/lib/archive';
import { revealOnOpen } from '@/lib/reveal';
import { NewContactPicker } from '../NewContactPicker';
import { ROW_BTN } from './styles';

const DANGER: React.CSSProperties = { ...ROW_BTN, background: '#c53030', color: 'white', border: '1px solid #c53030' };

// The inline Archive… confirm on an Admin row (Hidden people, People not in SRP; owner's Q172). The same words as in
// Edit details. When the person is their family's contact, a new contact is picked first and set by the same request.
// onDone gets a note worth showing after the row is gone (a login Clerk kept), or null.
export default function ArchiveConfirm({ individualId, name, household, onDone, onCancel }: {
  individualId: string; name: string; household: ContactHousehold | null | undefined;
  onDone: (note: string | null) => void; onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [newContact, setNewContact] = useState<string | null>(null);
  const [question, detail] = archiveConfirm(name);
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
    else setFailure(archive.status === 'FAILED' ? (archive.message ?? "This didn't finish.") : 'Requested. It finishes once SRP has it.');
  };

  return (
    <div ref={revealOnOpen} style={{ width: '100%', boxSizing: 'border-box', marginTop: 6, padding: 10, border: '1px solid #fed7d7', borderRadius: 6, background: '#fff5f5', display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ fontWeight: 600, fontSize: 14 }}>{question}</div>
      <div style={{ fontSize: 13, color: '#4a5568' }}>{detail}</div>
      {choices && <NewContactPicker name={name} choices={choices} value={newContact} disabled={busy} onChange={setNewContact} />}
      {failure && <div role="alert" style={{ color: '#c53030', fontSize: 13 }}>{failure}</div>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" disabled={busy} onClick={onCancel} style={ROW_BTN}>Cancel</button>
        <button type="button" disabled={busy || !ready} onClick={() => void send()} style={{ ...DANGER, opacity: busy || !ready ? 0.5 : 1 }}>{busy ? 'Archiving…' : 'Archive'}</button>
      </div>
    </div>
  );
}
