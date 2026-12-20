import { useState } from 'react';
import { hiddenText, sizeText } from '@/lib/households';
import type { PlaceShow } from '@/lib/nucleusUrl';
import type { PlaceActivity, PlaceFamily, PlacePerson } from '@/lib/placeLists';
import { PersonName } from '../PersonName';
import { RoleMarks } from '../people/RoleMarks';
import PlaceList, { LIST_ROW, ListControls, MUTED } from './PlaceList';

// What opens in the person popup, the one Home's search uses.
export type OpenPerson = { id: string; name: string; nucleus: string | null; householdSize: number; inSrp: boolean };
// refreshKey: see PlaceList.
type Props = { placeId: string; show: PlaceShow; refreshKey: number; onOpenPerson: (p: OpenPerson) => void };

const SUB: React.CSSProperties = { display: 'block', fontSize: 12, color: '#718096' };

export function PlacePeople({ placeId, show, refreshKey, onOpenPerson }: Props) {
  const [sort, setSort] = useState('FAMILY_NAME');
  const [search, setSearch] = useState('');
  return (
    <>
      <ListControls label="people" placeholder="Name…" sort={sort} onSort={setSort} onSearch={setSearch} sorts={[['FAMILY_NAME', 'Family name'], ['FIRST_NAME', 'First name']]} />
      <PlaceList<PlacePerson> placeId={placeId} refreshKey={refreshKey} query={{ kind: 'people', ...show, search, sort, finished: false }} none={search ? 'No matches.' : 'No one.'}>
        {p => {
          const body = (
            <>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span><PersonName name={sort === 'FAMILY_NAME' ? p.familyFirst : p.name} inSrp={p.inSrp} /></span>
                <RoleMarks row={p} isHome={false} />
              </span>
              {p.nucleus && <span style={SUB}>{p.nucleus}</span>}
            </>
          );
          return p.canOpen
            ? <button key={p.id} type="button" style={{ ...LIST_ROW, cursor: 'pointer' }} onClick={() => onOpenPerson(p)}>{body}</button>
            : <div key={p.id} style={LIST_ROW}>{body}</div>;
        }}
      </PlaceList>
    </>
  );
}

export function PlaceFamilies({ placeId, show, refreshKey, onOpenPerson }: Props) {
  const [sort, setSort] = useState('NAME');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({});
  return (
    <>
      <ListControls label="families" placeholder="Name or address…" sort={sort} onSort={setSort} onSearch={setSearch} sorts={[['NAME', 'Name'], ['ADDRESS', 'Address']]} />
      <PlaceList<PlaceFamily> placeId={placeId} refreshKey={refreshKey} query={{ kind: 'families', ...show, search, sort, finished: false }} none={search ? 'No matches.' : 'None.'}>
        {f => {
          const hidden = hiddenText(f.hidden);
          return (
            <div key={f.id} style={{ borderBottom: '1px solid #edf2f7' }}>
              <button type="button" aria-expanded={!!open[f.id]} onClick={() => setOpen(o => ({ ...o, [f.id]: !o[f.id] }))}
                style={{ ...LIST_ROW, borderBottom: 'none', display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <span aria-hidden style={{ fontSize: 11, color: '#4a5568' }}>{open[f.id] ? '▼' : '▶'}</span>
                <span style={{ flex: 1, minWidth: 0 }}>{f.title}
                  {(f.address || f.nucleus) && <span style={SUB}>{[f.address, f.nucleus].filter(Boolean).join(' · ')}</span>}
                </span>
                <span style={{ fontSize: 11, color: '#4a5568', background: '#edf2f7', borderRadius: 8, padding: '1px 6px', whiteSpace: 'nowrap' }}>{sizeText(f.size)}</span>
              </button>
              {open[f.id] && (
                <div style={{ padding: '0 4px 10px 23px', fontSize: 13, color: '#4a5568' }}>
                  {f.members.map(m => {
                    const name = <>{m.isContact ? '★ ' : ''}<PersonName name={m.name} inSrp={m.inSrp} /></>;
                    return m.canOpen
                      ? <button key={m.id} type="button" onClick={() => onOpenPerson({ id: m.id, name: m.name, nucleus: null, householdSize: f.size, inSrp: m.inSrp })}
                          style={{ display: 'block', width: '100%', minHeight: 44, padding: 0, background: 'none', border: 'none', font: 'inherit', color: '#2b6cb0', textAlign: 'left', cursor: 'pointer' }}>{name}</button>
                      : <div key={m.id} style={{ padding: '2px 0' }}>{name}</div>;
                  })}
                  {hidden && <div style={{ ...MUTED, marginTop: 2 }}>{hidden}</div>}
                </div>
              )}
            </div>
          );
        }}
      </PlaceList>
    </>
  );
}

// Running ones; finished ones are read only when asked for. Not filtered by registration: that describes people.
export function PlaceActivities({ placeId, side, refreshKey }: { placeId: string; side: PlaceShow['side']; refreshKey: number }) {
  const [finished, setFinished] = useState(false);
  const list = (done: boolean, none: string) => (
    <PlaceList<PlaceActivity> placeId={placeId} refreshKey={refreshKey} none={none} query={{ kind: 'activities', side, registered: 'ALL', search: '', sort: '', finished: done }}>
      {a => <div key={a.id} style={LIST_ROW}>{a.line}<span style={SUB}>{a.detail}</span></div>}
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
