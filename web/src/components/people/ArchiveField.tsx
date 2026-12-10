import { useState } from 'react';
import type { PersonDetails } from '@/lib/clusterNotebook';
import { archiveConfirm, archiveDoneNote, archivedNote, newContactChoices, unarchiveConfirm } from '@/lib/archive';
import { NewContactPicker } from '../NewContactPicker';
import { individualDisplayName } from '@/lib/personName';
import { revealOnOpen } from '@/lib/reveal';
import { sendArchive } from './api';
import { btn } from './shared';

const ERROR: React.CSSProperties = { fontSize: 13, color: '#c53030' };
const BOX: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 6, padding: 10, borderRadius: 6 };

// ArchivedBanner: at the top of Edit details for an archived person.
export function ArchivedBanner({ details }: { details: PersonDetails }) {
  if (!details.archivedAt) return null;
  return (
    <div role="status" style={{ ...BOX, border: '1px solid #cbd5e0', background: '#edf2f7', fontSize: 14, fontWeight: 600, color: '#4a5568' }}>
      {archivedNote(details.archivedAt, details.archivedIn ?? null)}
    </div>
  );
}

// Archive or unarchive a person, at the end of Edit details (owner's Q172, Q174). Only for an Administrator or CSO of
// the person's cluster (canArchive). Each has its own confirm and its own request, apart from the main Save.
// Archiving someone in SRP is refused for now (IN_SRP_NOT_YET, until cluster-notebook's part C); the refusal is shown.

export function ArchiveField({ details, disabled, onChanged }: {
  details: PersonDetails; disabled: boolean;
  // The details with archivedAt (and archivedIn) as they now are.
  onChanged: (next: PersonDetails) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [note, setNote] = useState('');
  const [newContact, setNewContact] = useState<string | null>(null);
  if (!details.canArchive) return null;

  const name = individualDisplayName(details.individual);
  const archived = Boolean(details.archivedAt);
  const [question, detail] = archived ? unarchiveConfirm(name) : archiveConfirm(name);
  const off = disabled || busy;
  const household = details.individual.household;
  const choices = archived ? null : newContactChoices(details.individual.id, household);
  const ready = !choices || newContact !== null;

  async function send() {
    setBusy(true); setFailure(''); setNote('');
    try {
      const r = await sendArchive(details.individual.id, name, !archived,
        choices && household && newContact ? { householdId: household.id, individualId: newContact } : null);
      if (r.status === 'DONE') {
        setNote(archiveDoneNote(r.code) ?? '');
        onChanged({ ...details, archivedAt: archived ? null : (r.finishedAt ?? new Date().toISOString()), archivedIn: archived ? null : 'HERE' });
      } else {
        // Someone in SRP: the worker carries it out (cluster-notebook's part C).
        setNote(r.status === 'FAILED' ? (r.message ?? "This didn't finish.") : 'Requested. It finishes once SRP has it.');
      }
    } catch (e: unknown) {
      setFailure(e instanceof Error ? e.message : archived ? "Couldn't unarchive this person" : "Couldn't archive this person");
    } finally {
      setConfirming(false);
      setBusy(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, borderTop: '1px solid #e2e8f0', paddingTop: 12 }}>
      {confirming ? (
        // Scrolled into view on opening: at the end of a long form it would open below the fold on a phone.
        <div ref={revealOnOpen}
          style={{ ...BOX, border: `1px solid ${archived ? '#bee3f8' : '#feb2b2'}`, background: archived ? '#ebf8ff' : '#fff5f5' }}>
          <div style={{ fontWeight: 600 }}>{question}</div>
          <div style={{ fontSize: 13, color: '#4a5568' }}>{detail}</div>
          {choices && <NewContactPicker name={name} choices={choices} value={newContact} disabled={off} onChange={setNewContact} />}
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" disabled={off} onClick={() => setConfirming(false)} style={btn('white', '#4a5568', '#cbd5e0')}>Cancel</button>
            <button type="button" disabled={off || !ready} onClick={() => void send()} style={archived ? btn('#3182ce', 'white') : btn('#c53030', 'white')}>
              {busy ? (archived ? 'Unarchiving…' : 'Archiving…') : (archived ? 'Unarchive' : 'Archive')}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" disabled={off} onClick={() => { setFailure(''); setConfirming(true); }}
          style={{ ...btn('white', archived ? '#2b6cb0' : '#c53030', archived ? '#bee3f8' : '#feb2b2'), alignSelf: 'flex-start' }}>
          {archived ? 'Unarchive…' : 'Archive…'}
        </button>
      )}
      {note && <div style={{ fontSize: 13, color: '#4a5568' }}>{note}</div>}
      {failure && <div role="alert" style={ERROR}>{failure}</div>}
    </div>
  );
}
