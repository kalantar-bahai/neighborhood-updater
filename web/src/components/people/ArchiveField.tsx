import { useState } from 'react';
import type { PersonDetails } from '@/lib/clusterNotebook';
import { archiveConfirm, archiveDoneNote, archivedNote, newContactChoices, unarchiveConfirm } from '@/lib/archive';
import { archiveInSrpConfirm, archiveView, throughSrp, unarchiveInSrpConfirm } from '@/lib/archiveInSrp';
import ArchiveRequestBox from '../ArchiveRequestBox';
import { NewContactPicker } from '../NewContactPicker';
import { individualDisplayName } from '@/lib/personName';
import { revealOnOpen } from '@/lib/reveal';
import { sendArchive } from './api';
import { btn } from './shared';

const ERROR: React.CSSProperties = { fontSize: 13, color: '#c53030' };
const BOX: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 6, padding: 10, borderRadius: 6 };

// ArchivedBanner: at the top of Edit details. For an archived person, when and where. For someone in SRP while a
// request is under way, its steps (Edit details re-reads every 10 s meanwhile); after it stopped, why, what already
// happened, and Try again (#362). Scrolled into view as it appears, e.g. after confirming at the end of the form.
export function ArchivedBanner({ details, disabled, onChanged }: {
  details: PersonDetails; disabled: boolean; onChanged: (next: PersonDetails) => void;
}) {
  const view = archiveView(details);
  const a = details.archive;
  const archived = details.archivedAt
    ? <div role="status" style={{ ...BOX, border: '1px solid #cbd5e0', background: '#edf2f7', fontSize: 14, fontWeight: 600, color: '#4a5568' }}>
        {archivedNote(details.archivedAt, details.archivedIn ?? null)}
      </div>
    : null;
  if (!a || (view !== 'progress' && view !== 'stopped')) return archived;
  const retry = async () => {
    try {
      const r = await sendArchive(details.individual.id, individualDisplayName(details.individual), a.action === 'ARCHIVE');
      onChanged({ ...details, archive: r });
      return null;
    } catch (e: unknown) {
      return e instanceof Error ? e.message : "Couldn't try again";
    }
  };
  return <>{archived}<ArchiveRequestBox archive={a} stopped={view === 'stopped'} disabled={disabled} onRetry={retry} /></>;
}

// Archive or unarchive a person, at the end of Edit details (owner's Q172, Q174). Only for an Administrator or CSO of
// the person's cluster (canArchive). Each has its own confirm and its own request, apart from the main Save.
// For someone in SRP (#362) it files a request that runs in steps: ArchivedBanner shows it from then on, and this
// offer is hidden while it is open or after it stopped.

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
  if (archiveView(details) !== 'offer') return null;

  const name = individualDisplayName(details.individual);
  const archived = Boolean(details.archivedAt);
  const srp = throughSrp(details);
  const effects = details.archiveEffects ?? null;
  // Someone in SRP: what happens at once (only what applies) and what follows. Without archiveEffects, the general words.
  const inSrp = srp && !archived && effects ? archiveInSrpConfirm(name, effects) : null;
  const [question, detail] = srp && archived ? unarchiveInSrpConfirm(name)
    : inSrp ? [inSrp.question, inSrp.then]
    : archived ? unarchiveConfirm(name) : archiveConfirm(name);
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
        // Someone in SRP: the request runs in steps, shown at the top from now on.
        onChanged({ ...details, archive: r });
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
          {inSrp?.now && <div style={{ fontSize: 13, color: '#4a5568' }}>{inSrp.now}</div>}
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
