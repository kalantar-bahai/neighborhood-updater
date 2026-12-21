'use client';

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { inFamilyText } from '@/lib/households';
import type { PlacePerson } from '@/lib/placeLists';
import PersonChoice from '../PersonChoice';
import { useVisibleArea } from '../useVisibleArea';
import PlaceList, { useSettled } from './PlaceList';

// The Families card's person picker on a place's page (#538): the nucleus's bottom sheet, but searched and paged by
// cluster-notebook, among people in no nucleus (whoever lives at a nucleus is changed from there). `taken`: people who
// can't be chosen here (already in this family; or, to start one, already in any family), shown greyed with why.
export default function PlaceFamilyPicker({ placeId, title, note, taken, onPick, onClose }: {
  placeId: string; title: string; note?: string; taken: (p: PlacePerson) => boolean; onPick: (p: PlacePerson) => void; onClose: () => void;
}) {
  const [text, setText, search] = useSettled();
  const searchRef = useRef<HTMLInputElement>(null);
  const area = useVisibleArea();
  useEffect(() => { searchRef.current?.focus(); }, []);

  return createPortal(
    <div style={{ position: 'fixed', left: 0, right: 0, ...(area ? { top: area.top, height: area.height } : { top: 0, bottom: 0 }), zIndex: 1000, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
      <div onClick={onClose} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.4)' }} />
      <div role="dialog" aria-modal="true" aria-label={title} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}
        style={{ position: 'relative', background: 'white', borderRadius: '12px 12px 0 0', maxHeight: '85%', display: 'flex', flexDirection: 'column', padding: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: '#2d3748' }}>{title}</div>
          <button type="button" aria-label="Close" onClick={onClose} style={{ minWidth: 44, minHeight: 44, background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#4a5568' }}>×</button>
        </div>
        {note && <div style={{ fontSize: 12, color: '#718096', marginBottom: 6 }}>{note}</div>}
        <input ref={searchRef} type="search" aria-label="Search names" placeholder="Search names…" value={text} onChange={e => setText(e.target.value)}
          style={{ boxSizing: 'border-box', width: '100%', minHeight: 44, padding: '6px 10px', border: '1px solid #e2e8f0', borderRadius: 6, fontSize: 16 }} />
        <div style={{ overflowY: 'auto', overscrollBehavior: 'contain', marginTop: 8 }}>
          <PlaceList<PlacePerson> placeId={placeId} none={search ? 'No matches.' : 'No one to choose.'}
            query={{ kind: 'people', side: 'NOT_IN_NUCLEUS', registered: 'ALL', search, sort: 'FAMILY_NAME', finished: false }}>
            {p => {
              const off = taken(p);
              return (
                <button key={p.id} type="button" disabled={off} onClick={() => onPick(p)}
                  style={{ display: 'block', width: '100%', minHeight: 44, padding: '6px 4px', background: 'none', border: 'none', borderBottom: '1px solid #e2e8f0', textAlign: 'left', font: 'inherit', cursor: off ? 'default' : 'pointer', opacity: off ? 0.5 : 1 }}>
                  <PersonChoice name={p.familyFirst} inSrp={p.inSrp} ageCategory={p.ageCategory} address={null} place={null}
                    second={p.household ? inFamilyText(p.household.title) : null} />
                </button>
              );
            }}
          </PlaceList>
        </div>
      </div>
    </div>,
    document.body,
  );
}
