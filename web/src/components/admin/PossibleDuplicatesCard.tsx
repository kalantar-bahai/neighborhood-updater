'use client';

import { useState } from 'react';
import type { PersonSummary, PossibleDuplicate } from '@/lib/clusterNotebook';
import { mergePairUrl } from '@/lib/personActions';
import CollapsibleCard from '../CollapsibleCard';
import { PersonPopup } from '../PersonPopup';
import { ROW_BTN, SMALL_ACTION } from './styles';
import { individualDisplayName } from '@kalantar-bahai/activity-ui';

const NAME: React.CSSProperties = { border: 'none', background: 'none', padding: 0, minHeight: 32, fontSize: 14, color: '#2b6cb0', textDecoration: 'underline', cursor: 'pointer', textAlign: 'left' };
const MUTED: React.CSSProperties = { fontSize: 12, color: '#718096' };

const birthdates = (same: boolean | null) => (same === null ? 'Birthdates not compared: one is missing' : same ? 'Same birthdate' : 'Different birthdates');
const place = (p: PersonSummary) => [p.place?.locality, p.place?.name].filter(Boolean).join(' › ');

// Someone added here and someone of the same name a read of SRP brought in (#498): for Administrators, who can merge
// them. Not there when there are none. A name opens the person; Merge… opens the merge page with both filled in.
export default function PossibleDuplicatesCard({ list, error, onReload }: { list: PossibleDuplicate[] | null; error: string; onReload: () => void }) {
  const [open, setOpen] = useState(false);
  const [looking, setLooking] = useState<PersonSummary | null>(null);
  if (!list?.length && !error) return null;

  const side = (p: PersonSummary, from: string) => (
    <div>
      <button type="button" style={NAME} onClick={() => setLooking(p)}>{individualDisplayName(p)}</button>
      <div style={MUTED}>{[from, place(p)].filter(Boolean).join(' · ')}</div>
    </div>
  );
  return (
    <CollapsibleCard title={list ? `Possible duplicates (${list.length})` : 'Possible duplicates'} open={open} onToggle={() => { if (!open) onReload(); setOpen(!open); }}>
      {error && (
        <div style={{ color: '#c53030', fontSize: 13, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>{error}</span>
          <button type="button" onClick={onReload} style={ROW_BTN}>Try again</button>
        </div>
      )}
      {list?.map(d => (
        <div key={`${d.here.id}:${d.inSrp.id}`} style={{ borderTop: '1px solid #edf2f7', padding: '8px 0' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, overflowWrap: 'anywhere' }}>
            {side(d.here, 'Added here')}
            {side(d.inSrp, 'From SRP')}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 6 }}>
            <span style={{ fontSize: 13, color: '#4a5568' }}>{birthdates(d.sameBirthdate)}</span>
            <button type="button" style={SMALL_ACTION} onClick={() => window.location.assign(mergePairUrl(d.inSrp.id, d.here.id))}>Merge…</button>
          </div>
        </div>
      ))}
      {looking && <PersonPopup person={{ id: looking.id, name: individualDisplayName(looking), nucleus: looking.place?.homeNucleus ?? null, householdSize: 1, inSrp: looking.inSrp }} onClose={() => setLooking(null)} />}
    </CollapsibleCard>
  );
}
