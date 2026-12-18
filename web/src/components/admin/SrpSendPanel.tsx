'use client';

import { useEffect, useRef, useState } from 'react';
import type { AdminPersonSend, PersonDetails, PersonSummary, SrpPersonSend } from '@/lib/clusterNotebook';
import { adminRead, adminWrite } from '@/lib/apiClient';
import { canCancel, confirmSend, noFamilyName, needsSettle, readAgainIn, sendLines, sendStep, settleWords } from '@/lib/srpSend';
import type { SrpNeed } from '@/lib/addPerson';
import { individualDisplayName } from '@/lib/personName';
import { revealOnOpen } from '@/lib/reveal';
import { fetchDetails } from '../people/api';
import { PersonDetailsEditor } from '../people/PersonDetailsEditor';
import { PersonPopup } from '../PersonPopup';
import { BLUE, CLOSE_X, SMALL_ACTION } from './styles';

const BOX: React.CSSProperties = { position: 'relative', marginTop: 4, padding: '10px 36px 10px 10px', border: '1px solid #e2e8f0', borderRadius: 6, background: '#f7fafc', display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14 };
const GREY: React.CSSProperties = { fontSize: 13, color: '#4a5568' };
const RAW: React.CSSProperties = { fontSize: 11, color: '#718096', overflowWrap: 'anywhere' };

// Add to SRP for one person (owner 2026-12-14; cluster-notebook #478). step: under their row after the icon's tap: what
// stands in the way (details to fill in, a possible duplicate, other reasons) or a short confirm naming everyone who
// goes, then the request's progress. state: in their opened panel, the latest request only (nothing when there's none).
// onChanged: the list is read again (the dot follows the request). onFinished: a request seen on its way has finished
// (the card says who was added). While on its way it is read again (readAgainIn), until it finishes or closes.
export default function SrpSendPanel({ cluster, individualId, mode, onChanged, onClose, onFinished }: {
  cluster: string; individualId: string; mode: 'step' | 'state'; onChanged: () => void; onClose?: () => void;
  onFinished?: (send: SrpPersonSend) => void;
}) {
  const [person, setPerson] = useState<AdminPersonSend | null>(null);
  // The read's error, and the last action's refusal (kept through the read that follows it, e.g. NOT_YET_AVAILABLE).
  const [error, setError] = useState('');
  const [refused, setRefused] = useState('');
  const [busy, setBusy] = useState(false);
  const [reads, setReads] = useState(0);
  // The details editor, on what SRP still needs from one person; and someone already in SRP, opened to look at.
  const [fixing, setFixing] = useState<{ details: PersonDetails; needs: SrpNeed[] } | null>(null);
  const [looking, setLooking] = useState<PersonSummary | null>(null);
  // The person whose "Not in SRP" is being asked about once more.
  const [settling, setSettling] = useState<string | null>(null);
  // The request was seen on its way: its end is news (onFinished).
  const wasGoing = useRef(false);
  const lastStatus = useRef<string | undefined>(undefined);

  useEffect(() => {
    let live = true;
    void adminRead(`/api/admin/srp-send?cluster=${encodeURIComponent(cluster)}&individualId=${encodeURIComponent(individualId)}`, "Couldn't check this person")
      .then(({ data, error }) => {
        if (!live) return;
        if (error) { setError(error); return; }
        setError(''); setPerson(data.person);
        const send: SrpPersonSend | null = data.person.srpSend;
        const going = readAgainIn(send) !== null;
        if (wasGoing.current && !going) { if (send) onFinished?.(send); onChanged(); }
        else if (send?.status !== lastStatus.current) onChanged();
        wasGoing.current = going;
        lastStatus.current = send?.status;
      });
    return () => { live = false; };
    // onChanged and onFinished are read when the answer comes; a new one must not read again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cluster, individualId, reads]);
  const reread = () => setReads(n => n + 1);
  // On its way: read again (every few seconds, or every 30 s while SRP's search may still find someone), until it
  // finishes or the panel closes.
  const wait = readAgainIn(person?.srpSend ?? null);
  useEffect(() => {
    if (wait === null) return;
    const t = setTimeout(() => setReads(n => n + 1), wait);
    return () => clearTimeout(t);
  }, [wait, reads]);

  const act = async (action: 'send' | 'cancel' | 'settle', id = individualId) => {
    if (busy) return;
    setBusy(true); setRefused('');
    const { error } = await adminWrite('/api/admin/srp-send', 'POST', { cluster, individualId: id, action }, "Couldn't do that");
    setBusy(false);
    setRefused(error);
    // Sent: its end is news even if it has already finished by the next read (review of #454).
    if (!error && action === 'send') wasGoing.current = true;
    reread();
    onChanged();
  };

  const fix = async (who: PersonSummary, needs: SrpNeed[]) => {
    setRefused('');
    const d = await fetchDetails(null, who.id);
    if (d.status === 'ok' && d.details) setFixing({ details: d.details, needs });
    else setRefused(d.status === 'error' ? d.error ?? "Couldn't load their details." : "You can't edit this person's details.");
  };

  const closeX = onClose && <button type="button" aria-label="Close" title="Close" onClick={onClose} style={CLOSE_X}>×</button>;
  if (!person) {
    if (mode === 'state') return error ? <div style={{ ...GREY, color: '#c53030' }}>{error}</div> : null;
    return <div style={BOX}>{closeX}{error ? <span style={{ color: '#c53030' }}>{error}</span> : <span style={GREY}>Checking…</span>}</div>;
  }
  const step = sendStep(person);
  const send = step.kind === 'state' || step.kind === 'done' ? step.send : step.kind === 'ready' ? step.before : person.srpSend;
  // The request, one line per person, with Cancel while it waits and, after an unknown outcome, "Not in SRP" per person.
  const progress = send && (
    <>
      {sendLines(send).map(({ text, raw }, i) => {
        const x = send.people[i];
        const words = x && needsSettle(x) ? settleWords(x.individual) : null;
        return (
          <div key={x?.individual.id ?? i} style={{ ...GREY, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span>{text}</span>
            {mode === 'state' && raw && <span style={RAW}>{raw}</span>}
            {/* An unknown outcome: what to do first, then once more before settling (a stray tap could mean a duplicate). */}
            {words && x && (settling === x.individual.id ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ color: '#2d3748' }}>{words.ask}</span>
                <button type="button" disabled={busy} onClick={() => setSettling(null)} style={SMALL_ACTION}>Cancel</button>
                <button type="button" disabled={busy} onClick={() => { setSettling(null); void act('settle', x.individual.id); }} style={{ ...SMALL_ACTION, ...BLUE }}>Not in SRP</button>
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span>{words.hint}</span>
                <button type="button" disabled={busy} onClick={() => setSettling(x.individual.id)} style={SMALL_ACTION}>Not in SRP…</button>
              </div>
            ))}
          </div>
        );
      })}
      {canCancel(send) && <button type="button" disabled={busy} onClick={() => void act('cancel')} style={{ ...SMALL_ACTION, alignSelf: 'flex-start' }}>Cancel sending</button>}
    </>
  );

  const editor = fixing && (
    <PersonDetailsEditor nucleus={null} details={fixing.details} inSrp={fixing.details.individual.inSrp} needs={fixing.needs}
      householdSize={fixing.details.individual.household?.members.length ?? 0}
      // Back to the same step: read again what still stands in the way.
      onSaved={() => { setFixing(null); reread(); onChanged(); }} onClose={() => setFixing(null)} />
  );
  const popup = looking && (
    <PersonPopup person={{ id: looking.id, name: individualDisplayName(looking), nucleus: null, householdSize: 1, inSrp: true }} onClose={() => setLooking(null)} />
  );

  if (mode === 'state') {
    return progress ? <div className="pd-section" style={{ gap: 4 }}><div className="pd-section-label">SRP</div>{progress}{(refused || error) && <div style={{ ...GREY, color: '#c53030' }}>{refused || error}</div>}</div> : null;
  }

  return (
    <div ref={revealOnOpen} style={BOX}>
      {closeX}
      {step.kind === 'state' && progress}
      {step.kind === 'done' && <div style={GREY}>In SRP.</div>}
      {step.kind === 'duplicate' && (
        <>
          <div>{individualDisplayName(step.who)} may already be in SRP:</div>
          {step.inSrp.map(x => (
            <button key={x.id} type="button" onClick={() => setLooking(x)} style={{ ...SMALL_ACTION, alignSelf: 'flex-start' }}>{individualDisplayName(x)}</button>
          ))}
          <div style={GREY}>If this is the same person, merge them instead.</div>
        </>
      )}
      {step.kind === 'fix' && (
        <>
          <div>SRP needs:</div>
          {step.fixes.map(f => (
            <div key={f.person.id} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ flex: 1, minWidth: 0 }}>{individualDisplayName(f.person)}: {f.words}</span>
              <button type="button" onClick={() => void fix(f.person, f.needs)} style={SMALL_ACTION}>Fill in</button>
            </div>
          ))}
          {step.others.map(r => <div key={r} style={GREY}>{r}</div>)}
        </>
      )}
      {step.kind === 'blocked' && step.reasons.map(r => <div key={r}>{r}</div>)}
      {step.kind === 'ready' && (
        <>
          {progress}
          <div style={{ fontWeight: 600 }}>{confirmSend(step.people)}</div>
          {noFamilyName(step.people) && <div style={GREY}>No family name.</div>}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" disabled={busy} onClick={onClose} style={SMALL_ACTION}>Cancel</button>
            <button type="button" disabled={busy} onClick={() => void act('send')} style={{ ...SMALL_ACTION, ...BLUE, opacity: busy ? 0.5 : 1 }}>{busy ? 'Sending…' : 'Add to SRP'}</button>
          </div>
        </>
      )}
      {(refused || error) && <div role="alert" style={{ color: '#c53030', fontSize: 13 }}>{refused || error}</div>}
      {editor}
      {popup}
    </div>
  );
}
