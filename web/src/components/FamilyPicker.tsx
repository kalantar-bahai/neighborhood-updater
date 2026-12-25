'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FAMILY_SORTS, familyTitle, inFamilyText, matchesCandidate, sortCandidates, type Candidate, type FamilySort } from '@/lib/households';
import PersonChoice from './PersonChoice';
import { usePlaceList } from './usePlaceList';
import { SHOW_ALL } from '@/lib/nucleusUrl';
import type { PlacePerson } from '@/lib/placeLists';
import { useVisibleArea } from '@kalantar-bahai/activity-ui';

// On a locality's or cluster's page (#542) the candidates are cluster-notebook's, searched and a page at a time, among
// people in no nucleus (one at a nucleus is changed from there); keep says who may be chosen.
type PlaceCandidates = { placeId: string; keep: (c: Candidate) => boolean };

// A place's person as a candidate: their family, if any, is the one adding them moves them out of.
function candidate(p: PlacePerson): Candidate {
  const h = p.household;
  return {
    id: p.id, name: p.name, familyTitle: h ? familyTitle(h) : null, fromHouseholdId: h?.id ?? null,
    // Sorted by cluster-notebook, so the sort keys aren't needed.
    familyName: '', firstName: '', address: null, ageCategory: p.ageCategory, inSrp: p.inSrp,
  };
}

// A bottom sheet for choosing a person to add to, or start, a family. Portaled because cards clip overflow.
export default function FamilyPicker({ title, note, candidates: given, place, onPick, onClose }: {
  title: string; note?: string; onPick: (c: Candidate) => void; onClose: () => void;
} & ({ candidates: Candidate[]; place?: undefined } | { candidates?: undefined; place: PlaceCandidates })) {
  const [query, setQuery] = useState('');
  const [asked, setAsked] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const [sortBy, setSortBy] = useState<FamilySort>('name');
  const found = usePlaceList<PlacePerson>('people', place?.placeId ?? null, { ...SHOW_ALL, side: 'NOT_IN_NUCLEUS' },
    { filter: 'all', age: 'all', search: asked, sort: 'FAMILY_NAME' }, 0);
  const candidates = given ?? (found.rows ?? []).map(candidate).filter(c => place!.keep(c));
  const searchRef = useRef<HTMLInputElement>(null);
  const area = useVisibleArea();
  useEffect(() => { searchRef.current?.focus(); }, []);
  const q = query.trim().toLowerCase();
  const shown = place ? candidates : sortCandidates(q ? candidates.filter(c => matchesCandidate(c, q)) : candidates, sortBy);

  return createPortal(
    <div style={{ position: 'fixed', left: 0, right: 0, ...(area ? { top: area.top, height: area.height } : { top: 0, bottom: 0 }), zIndex: 1000, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
      <div onClick={onClose} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.4)' }} />
      <div role="dialog" aria-modal="true" aria-label={title} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }} style={{ position: 'relative', background: 'white', borderRadius: '12px 12px 0 0', maxHeight: '85%', display: 'flex', flexDirection: 'column', padding: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: '#2d3748' }}>{title}</div>
          <button type="button" aria-label="Close" onClick={onClose} style={{ minWidth: 44, minHeight: 44, background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#4a5568' }}>×</button>
        </div>
        {note && <div style={{ fontSize: 12, color: '#718096', marginBottom: 6 }}>{note}</div>}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {/* A place's come sorted by family name from cluster-notebook. */}
          {!place && (
            <select value={sortBy} onChange={e => setSortBy(e.target.value as FamilySort)} aria-label="Sort people" style={{ width: 'auto', minHeight: 44, fontSize: 16 }}>
              {FAMILY_SORTS.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}
            </select>
          )}
          <input
            ref={searchRef}
            type="search"
            aria-label="Search names or addresses"
            placeholder="Search names or addresses…"
            value={query}
            onChange={e => { const v = e.target.value; setQuery(v); clearTimeout(timer.current); timer.current = setTimeout(() => setAsked(v.trim()), 300); }}
            style={{ flex: 1, minWidth: 120, boxSizing: 'border-box', minHeight: 44, padding: '6px 10px', border: '1px solid #e2e8f0', borderRadius: 6, fontSize: 16 }}
          />
        </div>
        <div style={{ overflowY: 'auto', overscrollBehavior: 'contain', marginTop: 8 }}>
          {shown.length === 0 && <div style={{ fontSize: 13, color: '#718096', padding: 8 }}>{place && !found.rows ? 'Loading…' : 'No one to choose.'}</div>}
          {shown.map(c => {
            // Someone in another family also says which: adding them moves them out of it (#201: with the address).
            const second = [c.fromHouseholdId && c.familyTitle ? inFamilyText(c.familyTitle) : null, c.address].filter(Boolean).join(' · ') || null;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => onPick(c)}
                style={{ display: 'block', width: '100%', minHeight: 44, padding: '6px 4px', background: 'none', border: 'none', borderBottom: '1px solid #e2e8f0', textAlign: 'left', font: 'inherit', cursor: 'pointer' }}
              >
                <PersonChoice name={c.name} inSrp={c.inSrp} ageCategory={c.ageCategory} address={null} place={null} second={second} />
              </button>
            );
          })}
          {found.seeMore && (
            <button type="button" disabled={found.loadingMore} onClick={found.seeMore}
              style={{ fontSize: 14, color: '#2b6cb0', background: 'none', border: 'none', cursor: 'pointer', minHeight: 44, padding: '0 4px' }}>
              {found.loadingMore ? 'Loading…' : 'See more'}
            </button>
          )}
          {found.error && <div role="alert" style={{ fontSize: 13, color: '#c53030', padding: 8 }}>{found.error}</div>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
