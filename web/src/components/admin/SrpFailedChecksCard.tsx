'use client';

import { useEffect, useRef, useState } from 'react';
import type { SrpFailedCheck } from '@/lib/clusterNotebook';
import { checkOutcome, detailLines, failedLine, retryWait, withWaiting } from '@/lib/srpFailedChecks';
import CollapsibleCard from '../CollapsibleCard';
import { PersonPopup } from '../PersonPopup';
import { activityClient } from '../ActivityUi';
import { ROW_BTN } from './styles';
import { individualDisplayName } from '@kalantar-bahai/activity-ui';

const NAME: React.CSSProperties = { border: 'none', background: 'none', padding: 0, minHeight: 32, fontSize: 14, color: '#2b6cb0', textDecoration: 'underline', cursor: 'pointer', textAlign: 'left' };
const MUTED: React.CSSProperties = { fontSize: 12, color: '#718096' };
const POLL_MS = 5_000;
// The person page's own check client (ActivityUi.tsx), which na always gives; optional only in activity-ui's type.
const srp = activityClient.srpActivities!;

// People whose latest SRP check failed (#684, owner's Q310; cluster-notebook #820 part 1), so a read SRP refused
// doesn't go unnoticed. Like "SRP records that couldn't be read": not there when there are none. A name opens the
// person; Try again asks for the person check once (the person page's own client), then only reads it until it ends.
// cluster-notebook drops someone as soon as that check is queued, so the row is kept here, waiting, until then: read,
// they leave; failed, the list read again brings them back with the new date.
export default function SrpFailedChecksCard({ list, error, onReload }: { list: SrpFailedCheck[] | null; error: string; onReload: () => Promise<void> | void }) {
  const [open, setOpen] = useState(false);
  const [looking, setLooking] = useState<SrpFailedCheck | null>(null);
  const [waiting, setWaiting] = useState<Record<string, SrpFailedCheck>>({});
  const [failed, setFailed] = useState<Record<string, string>>({});
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const rows = withWaiting(list, waiting);
  if (!rows.length && !error) return null;
  const now = new Date();
  const drop = (id: string) => setWaiting(w => Object.fromEntries(Object.entries(w).filter(([k]) => k !== id)));
  const poll = (id: string) => {
    setTimeout(async () => {
      if (!live.current) return;
      const { s } = await srp.read(id);
      if (!live.current) return;
      // A read that didn't get through is asked again; it never asks for a new check.
      if (checkOutcome(s?.status) === 'waiting') { poll(id); return; }
      void Promise.resolve(onReload()).then(() => drop(id));
    }, POLL_MS);
  };
  const tryAgain = async (f: SrpFailedCheck) => {
    const id = f.person.id;
    setWaiting(w => ({ ...w, [id]: f }));
    setFailed(e => ({ ...e, [id]: '' }));
    const { error: refused } = await srp.check(id);
    if (!live.current) return;
    if (refused) { drop(id); setFailed(e => ({ ...e, [id]: refused })); return; }
    poll(id);
  };
  const title = "People we couldn't read from SRP";
  return (
    <CollapsibleCard title={list ? `${title} (${rows.length})` : title} open={open} onToggle={() => { if (!open) void onReload(); setOpen(!open); }}>
      {error && (
        <div style={{ color: '#c53030', fontSize: 13, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>{error}</span>
          <button type="button" onClick={() => void onReload()} style={ROW_BTN}>Try again</button>
        </div>
      )}
      {rows.map(r => {
        const id = r.check.person.id;
        const wait = r.waiting ? null : retryWait(r.check, now);
        const details = detailLines(r.check);
        return (
          <div key={id} style={{ borderTop: '1px solid #edf2f7', padding: '8px 0', overflowWrap: 'anywhere' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <button type="button" style={NAME} onClick={() => setLooking(r.check)}>{individualDisplayName(r.check.person)}</button>
              {r.waiting ? <span style={MUTED}>Waiting…</span>
                : wait ? <span style={MUTED}>Try again {wait}</span>
                : <button type="button" onClick={() => void tryAgain(r.check)} style={ROW_BTN}>Try again</button>}
            </div>
            <div style={MUTED}>{failedLine(r.check)}</div>
            {failed[id] && <div role="alert" style={{ fontSize: 13, color: '#c53030' }}>{failed[id]}</div>}
            {details.length > 0 && (
              <details style={MUTED}>
                <summary style={{ cursor: 'pointer', minHeight: 44, display: 'flex', alignItems: 'center' }}>Details</summary>
                {detailLines(r.check).map((l, i) => <div key={i}>{l}</div>)}
              </details>
            )}
          </div>
        );
      })}
      {looking && <PersonPopup person={{ id: looking.person.id, name: individualDisplayName(looking.person), nucleus: looking.person.place?.homeNucleus ?? null, householdSize: 1, inSrp: looking.person.inSrp }} onClose={() => setLooking(null)} />}
    </CollapsibleCard>
  );
}
