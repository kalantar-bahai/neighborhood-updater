'use client';

import { useState } from 'react';
import type { PersonSummary, SrpDataWarning } from '@/lib/clusterNotebook';
import { byPerson, warningLine } from '@/lib/srpDataWarnings';
import CollapsibleCard from '../CollapsibleCard';
import { PersonPopup } from '../PersonPopup';
import { ROW_BTN } from './styles';
import { individualDisplayName } from '@kalantar-bahai/activity-ui';

const NAME: React.CSSProperties = { border: 'none', background: 'none', padding: 0, minHeight: 32, fontSize: 14, color: '#2b6cb0', textDecoration: 'underline', cursor: 'pointer', textAlign: 'left' };
const MUTED: React.CSSProperties = { fontSize: 12, color: '#718096' };

// SRP data to check (#684 list 2, owner's Q310; cluster-notebook #820 part 2): values srp-client read but found odd on
// someone's SRP record, to be put right in SRP. One row a person, with a line for each; not there when there are none.
// A name opens the person. The next check that no longer finds it takes it off (cluster-notebook's side).
export default function SrpDataWarningsCard({ list, error, onReload }: { list: SrpDataWarning[] | null; error: string; onReload: () => Promise<void> | void }) {
  const [open, setOpen] = useState(false);
  const [looking, setLooking] = useState<PersonSummary | null>(null);
  const rows = byPerson(list);
  if (!rows.length && !error) return null;
  const title = 'SRP data to check';
  return (
    <CollapsibleCard title={list ? `${title} (${rows.length})` : title} open={open} onToggle={() => { if (!open) void onReload(); setOpen(!open); }}>
      {error && (
        <div style={{ color: '#c53030', fontSize: 13, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>{error}</span>
          <button type="button" onClick={() => void onReload()} style={ROW_BTN}>Try again</button>
        </div>
      )}
      {rows.map(r => (
        <div key={r.person.id} style={{ borderTop: '1px solid #edf2f7', padding: '8px 0', overflowWrap: 'anywhere' }}>
          <button type="button" style={NAME} onClick={() => setLooking(r.person)}>{individualDisplayName(r.person)}</button>
          {r.warnings.map((x, i) => <div key={i} style={MUTED}>{warningLine(x)}</div>)}
        </div>
      ))}
      {looking && <PersonPopup person={{ id: looking.id, name: individualDisplayName(looking), nucleus: looking.place?.homeNucleus ?? null, householdSize: 1, inSrp: looking.inSrp }} onClose={() => setLooking(null)} />}
    </CollapsibleCard>
  );
}
