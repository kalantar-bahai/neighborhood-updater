import { useState } from 'react';
import type { PlaceShow } from '@/lib/nucleusUrl';
import type { ActivityType, PlaceActivity } from '@/lib/placeLists';
import PlaceList, { LIST_ROW } from './PlaceList';

// What opens in the person popup, the one Home's search uses.
export type OpenPerson = { id: string; name: string; nucleus: string | null; householdSize: number; inSrp: boolean };

const SUB: React.CSSProperties = { display: 'block', fontSize: 12, color: '#718096' };

// Running ones; finished ones are read only when asked for. Not filtered by registration: that describes people.
// One kind of a place's activities (#538), running first and the finished ones folded; each opens.
export function PlaceActivities({ placeId, side, type, refreshKey, onOpen }: {
  placeId: string; side: PlaceShow['side']; type: ActivityType; refreshKey: number; onOpen: (id: string) => void;
}) {
  const [finished, setFinished] = useState(false);
  const list = (done: boolean, none: string) => (
    <PlaceList<PlaceActivity> placeId={placeId} refreshKey={refreshKey} none={none} query={{ kind: 'activities', side, registered: 'ALL', search: '', sort: '', finished: done, type }}>
      {a => (
        <button key={a.id} type="button" onClick={() => onOpen(a.id)}
          style={{ ...LIST_ROW, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
          <span style={{ minWidth: 0 }}>{a.line}<span style={SUB}>{a.detail}</span></span>
          <span aria-hidden style={{ color: '#a0aec0', flexShrink: 0 }}>›</span>
        </button>
      )}
    </PlaceList>
  );
  return (
    <>
      {list(false, 'None running.')}
      <button type="button" aria-expanded={finished} onClick={() => setFinished(f => !f)}
        style={{ ...LIST_ROW, borderBottom: 'none', color: '#4a5568', cursor: 'pointer' }}>{finished ? '▼' : '▶'} Finished</button>
      {finished && list(true, 'None finished.')}
    </>
  );
}
