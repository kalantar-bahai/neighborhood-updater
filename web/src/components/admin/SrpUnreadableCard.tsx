'use client';

import { useState } from 'react';
import type { SrpUnreadablePerson } from '@/lib/clusterNotebook';
import { unreadableLines, unreadableRow } from '@/lib/srpUnreadable';
import CollapsibleCard from '../CollapsibleCard';
import { PersonPopup } from '../PersonPopup';
import { ROW_BTN } from './styles';
import { individualDisplayName } from '@kalantar-bahai/activity-ui';

const NAME: React.CSSProperties = { border: 'none', background: 'none', padding: 0, minHeight: 32, fontSize: 14, color: '#2b6cb0', textDecoration: 'underline', cursor: 'pointer', textAlign: 'left' };
const MUTED: React.CSSProperties = { fontSize: 12, color: '#718096' };

// People whose latest SRP check set records aside (#613; owner's tutor Q44 A), so a change on SRP's side doesn't go
// unnoticed. Like Possible duplicates: not there when there are none. A name opens the person; Why lists the records.
export default function SrpUnreadableCard({ list, error, onReload }: { list: SrpUnreadablePerson[] | null; error: string; onReload: () => void }) {
  const [open, setOpen] = useState(false);
  const [looking, setLooking] = useState<SrpUnreadablePerson | null>(null);
  if (!list?.length && !error) return null;
  const now = new Date();
  const title = "SRP records that couldn't be read";
  return (
    <CollapsibleCard title={list ? `${title} (${list.length})` : title} open={open} onToggle={() => { if (!open) onReload(); setOpen(!open); }}>
      {error && (
        <div style={{ color: '#c53030', fontSize: 13, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>{error}</span>
          <button type="button" onClick={onReload} style={ROW_BTN}>Try again</button>
        </div>
      )}
      {list?.map(p => {
        const row = unreadableRow(p, now);
        return (
          <div key={p.person.id} style={{ borderTop: '1px solid #edf2f7', padding: '8px 0', overflowWrap: 'anywhere' }}>
            <button type="button" style={NAME} onClick={() => setLooking(p)}>{individualDisplayName(p.person)}</button>
            <div style={MUTED}>{[row.count, row.kinds, row.when].filter(Boolean).join(' · ')}</div>
            <details style={MUTED}>
              <summary style={{ cursor: 'pointer', minHeight: 44, display: 'flex', alignItems: 'center' }}>Why</summary>
              {unreadableLines(p).map((l, i) => <div key={i}>{l}</div>)}
            </details>
          </div>
        );
      })}
      {looking && <PersonPopup person={{ id: looking.person.id, name: individualDisplayName(looking.person), nucleus: looking.person.place?.homeNucleus ?? null, householdSize: 1, inSrp: looking.person.inSrp }} onClose={() => setLooking(null)} />}
    </CollapsibleCard>
  );
}
