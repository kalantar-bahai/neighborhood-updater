'use client';

import { useState } from 'react';
import type { SrpLeftOut } from '@/lib/clusterNotebook';
import { leftOutByLocality, leftOutTotal } from '@/lib/srpLeftOut';
import CollapsibleCard from '../CollapsibleCard';
import { PersonPopup } from '../PersonPopup';
import { ROW_BTN } from './styles';

const LINK: React.CSSProperties = { border: 'none', background: 'none', padding: 0, minHeight: 32, fontSize: 14, color: '#2b6cb0', textDecoration: 'underline', cursor: 'pointer', textAlign: 'left' };

// Records reads of SRP left out that are still open (#488, owner's Q226): the same card for Administrators and CSOs, only
// to look at, as each is put right in SRP. Not there when nothing is left out. Each locality opens on its own, count
// first. ClusterCards keeps the list and what is open, as a finished read in the SRP reads card leads here.
export default function SrpLeftOutCard({ list, error, onRetry, open, onToggle, openAt, onToggleLocality, ref }: {
  list: SrpLeftOut[] | null; error: string; onRetry: () => void;
  open: boolean; onToggle: () => void; openAt: string[]; onToggleLocality: (locality: string) => void;
  ref?: React.Ref<HTMLDivElement>;
}) {
  const [looking, setLooking] = useState<{ id: string; name: string; inSrp: boolean } | null>(null);
  if (!list?.length && !error) return null;
  return (
    <CollapsibleCard title={list ? `Left out of SRP reads (${leftOutTotal(list)})` : 'Left out of SRP reads'} open={open} onToggle={onToggle} ref={ref}>
      {error && (
        <div style={{ color: '#c53030', fontSize: 13, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>{error}</span>
          <button type="button" onClick={onRetry} style={ROW_BTN}>Try again</button>
        </div>
      )}
      {leftOutByLocality(list ?? []).map(l => {
        const shown = openAt.includes(l.locality);
        return (
          <div key={l.locality} style={{ borderTop: '1px solid #edf2f7' }}>
            <button type="button" aria-expanded={shown} onClick={() => onToggleLocality(l.locality)}
              style={{ border: 'none', background: 'none', padding: 0, minHeight: 44, width: '100%', textAlign: 'left', fontSize: 14, fontWeight: 600, color: '#2d3748', cursor: 'pointer' }}>
              <span aria-hidden style={{ fontSize: 11, marginRight: 6 }}>{shown ? '▼' : '▶'}</span>{l.locality} ({l.count})
            </button>
            {shown && l.reasons.map(r => (
              <div key={r.code} style={{ padding: '0 0 10px 17px' }}>
                <div style={{ fontSize: 13, color: '#4a5568' }}>{r.reason}</div>
                <ul style={{ listStyle: 'none', margin: '4px 0 0', padding: '0 0 0 12px', fontSize: 14 }}>
                  {r.records.map(x => (
                    <li key={x.id} style={{ padding: '2px 0' }}>
                      {x.text}
                      {/* SRP's own words, set off as theirs, then the code small (#545). */}
                      <div style={{ fontSize: 13, color: '#4a5568' }}>
                        {x.srpMessage && <span>SRP: <q style={{ fontStyle: 'italic' }}>{x.srpMessage}</q> </span>}
                        <span style={{ fontSize: 11, color: '#a0aec0' }}>{r.code}</span>
                      </div>
                      {x.same && <div><button type="button" style={LINK} onClick={() => setLooking(x.same)}>May be {x.same.name}</button></div>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        );
      })}
      {looking && <PersonPopup person={{ ...looking, nucleus: null, householdSize: 1 }} onClose={() => setLooking(null)} />}
    </CollapsibleCard>
  );
}
