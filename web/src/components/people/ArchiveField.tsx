import { useEffect, useRef, useState } from 'react';
import type { PersonDetails } from '@/lib/clusterNotebook';
import { archiveConfirm, archiveDoneNote, archivedNote, newContactChoices, unarchiveConfirm } from '@/lib/archive';
import { archiveInSrpConfirm, archiveView, throughSrp, unarchiveInSrpConfirm } from '@/lib/archiveInSrp';
import ArchiveRequestBox from '../ArchiveRequestBox';
import { NewContactPicker } from '../NewContactPicker';
import { individualDisplayName } from '@/lib/personName';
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

// Archive or unarchive a person: the confirm opened from the person menu (Q191; it used to sit at the end of Edit
// details). Only for an Administrator or CSO of the person's cluster (canArchive), when archiveView is 'offer'. For
// someone in SRP (#362) it files a request that runs in steps, which ArchivedBanner shows from then on.
export function ArchiveDialog({ details, onChanged, onClose }: {
  details: PersonDetails;
  // The details with archivedAt (and archivedIn, or the request) as they now are.
  onChanged: (next: PersonDetails) => void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  // A note worth reading, with the change it follows: the screen hears of the change only once the note is closed,
  // since the People card closes its panel (and this dialog with it) on a change (#392 review).
  const [note, setNote] = useState<{ text: string; next: PersonDetails } | null>(null);
  const [newContact, setNewContact] = useState<string | null>(null);
  // However the note is closed (its Close, Escape or a tap outside), the change is reported as the dialog goes.
  const pending = useRef<PersonDetails | null>(null);
  const report = useRef(onChanged);
  useEffect(() => { report.current = onChanged; });
  useEffect(() => () => { if (pending.current) report.current(pending.current); }, []);

  const name = individualDisplayName(details.individual);
  const archived = Boolean(details.archivedAt);
  const srp = throughSrp(details);
  const effects = details.archiveEffects ?? null;
  // Someone in SRP: what happens at once (only what applies) and what follows. Without archiveEffects, the general words.
  const inSrp = srp && !archived && effects ? archiveInSrpConfirm(name, effects) : null;
  const [question, detail] = srp && archived ? unarchiveInSrpConfirm(name)
    : inSrp ? [inSrp.question, inSrp.then]
    : archived ? unarchiveConfirm(name) : archiveConfirm(name);
  const household = details.individual.household;
  const choices = archived ? null : newContactChoices(details.individual.id, household);
  const ready = !choices || newContact !== null;

  async function send() {
    setBusy(true); setFailure('');
    try {
      const r = await sendArchive(details.individual.id, name, !archived,
        choices && household && newContact ? { householdId: household.id, individualId: newContact } : null);
      const done = archiveDoneNote(r.status === 'DONE' ? r.code : null);
      const next: PersonDetails = r.status === 'DONE'
        ? { ...details, archivedAt: archived ? null : (r.finishedAt ?? new Date().toISOString()), archivedIn: archived ? null : 'HERE' }
        // Someone in SRP: the request runs in steps, shown in Edit details and Inspect from now on.
        : { ...details, archive: r };
      // A note worth reading (a login the sign-in service kept) stays up until closed; otherwise the dialog closes.
      if (done) { pending.current = next; setNote({ text: done, next }); }
      else { onClose(); onChanged(next); }
    } catch (e: unknown) {
      setFailure(e instanceof Error ? e.message : archived ? "Couldn't unarchive this person" : "Couldn't archive this person");
    } finally {
      setBusy(false);
    }
  }

  if (note) {
    return (
      <div style={{ ...BOX, background: 'white' }}>
        <div style={{ fontSize: 14, color: '#2d3748' }}>{note.text}</div>
        <button type="button" onClick={onClose} style={{ ...btn('white', '#4a5568', '#cbd5e0'), alignSelf: 'flex-end' }}>Close</button>
      </div>
    );
  }
  return (
    <div style={{ ...BOX, border: `1px solid ${archived ? '#bee3f8' : '#feb2b2'}`, background: archived ? '#ebf8ff' : '#fff5f5' }}>
      <div style={{ fontWeight: 600 }}>{question}</div>
      {inSrp?.now && <div style={{ fontSize: 13, color: '#4a5568' }}>{inSrp.now}</div>}
      <div style={{ fontSize: 13, color: '#4a5568' }}>{detail}</div>
      {choices && <NewContactPicker name={name} choices={choices} value={newContact} disabled={busy} onChange={setNewContact} />}
      {failure && <div role="alert" style={ERROR}>{failure}</div>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" disabled={busy} onClick={onClose} style={btn('white', '#4a5568', '#cbd5e0')}>Cancel</button>
        <button type="button" disabled={busy || !ready} onClick={() => void send()} style={archived ? btn('#3182ce', 'white') : btn('#c53030', 'white')}>
          {busy ? (archived ? 'Unarchiving…' : 'Archiving…') : (archived ? 'Unarchive' : 'Archive')}
        </button>
      </div>
    </div>
  );
}
