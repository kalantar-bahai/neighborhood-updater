import { useEffect, useRef, useState } from 'react';
import { localityValue } from '@/lib/addPerson';
import { hiddenText, sizeText } from '@/lib/households';
import type { PlaceShow } from '@/lib/nucleusUrl';
import { AGE_FILTERS, placeFilters } from '@/lib/people';
import { individualDisplayName } from '@/lib/personName';
import type { PlaceData } from '@/lib/place';
import type { ActivityType, PlaceActivity, PlaceFamily, PlacePerson } from '@/lib/placeLists';
import { PersonName } from '../PersonName';
import { AddPerson } from '../people/AddPerson';
import { PeopleListBar, PeopleListRow } from '../people/PeopleList';
import { RoleMarks } from '../people/RoleMarks';
import { btn } from '../people/shared';
import PlaceList, { LIST_ROW, ListControls, MUTED } from './PlaceList';

// What opens in the person popup, the one Home's search uses.
export type OpenPerson = { id: string; name: string; nucleus: string | null; householdSize: number; inSrp: boolean };
// refreshKey: see PlaceList.
type Props = { placeId: string; show: PlaceShow; refreshKey: number; onOpenPerson: (p: OpenPerson) => void };

const SUB: React.CSSProperties = { display: 'block', fontSize: 12, color: '#718096' };

// What is typed, and what to ask for once the typing settles.
function useSettled(delay = 300): [string, (v: string) => void, string] {
  const [text, setText] = useState('');
  const [settled, setSettled] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return [text, v => { setText(v); clearTimeout(timer.current); timer.current = setTimeout(() => setSettled(v.trim()), delay); }, settled];
}

const PLACE_FILTERS = placeFilters();
const PEOPLE_SORTS = [{ key: 'FAMILY_NAME', label: 'Family name' }, { key: 'FIRST_NAME', label: 'First name' }];

// A locality's or cluster's People (#538, owner Q250): the nucleus card's bar and rows, a page at a time from
// cluster-notebook. + Add makes someone in a locality here, in no nucleus; on a cluster the form asks which.
export function PlacePeople({ place, show, refreshKey, onOpenPerson, onAdded }: Omit<Props, 'placeId'> & { place: PlaceData; onAdded: () => void }) {
  const [filter, setFilter] = useState('all');
  const [age, setAge] = useState('all');
  const [sort, setSort] = useState('FAMILY_NAME');
  const [text, setText, search] = useSettled();
  const [adding, setAdding] = useState(false);
  const localities = place.type === 'CLUSTER' ? place.localities.map(l => ({ id: l.id, name: l.name })) : [{ id: place.id, name: place.name }];
  return (
    <>
      <PeopleListBar search={text} onSearch={setText}
        filters={[
          { label: 'Filter people', value: filter, options: PLACE_FILTERS, onChange: setFilter },
          { label: 'Filter by age', value: age, options: AGE_FILTERS, onChange: setAge },
          { label: 'Sort people', value: sort, options: PEOPLE_SORTS, onChange: setSort },
        ]}
        action={place.canAddPerson && <button type="button" onClick={() => setAdding(true)} style={btn('#3182ce', 'white')}>+ Add</button>} />
      {adding && (
        <AddPerson clusters={[place.cluster.name]} atLocalities={localities} startNucleus={place.type === 'CLUSTER' ? null : localityValue(place.id)}
          onClose={() => setAdding(false)}
          onMade={d => { setAdding(false); onAdded(); onOpenPerson({ id: d.individual.id, name: individualDisplayName(d.individual), nucleus: null, householdSize: 0, inSrp: d.individual.inSrp }); }}
          // Someone already recorded: opened, not added (no "find and add here" on a place).
          onExisting={m => { setAdding(false); onOpenPerson({ id: m.id, name: m.name, nucleus: m.nucleus ?? null, householdSize: 0, inSrp: m.inSrp }); }} />
      )}
      <PlaceList<PlacePerson> placeId={place.id} refreshKey={refreshKey} query={{ kind: 'people', ...show, search, sort, finished: false, filter, age }}
        none={search || filter !== 'all' || age !== 'all' ? 'No matches.' : 'No one.'}>
        {p => (
          <div key={p.id} style={{ borderBottom: '1px solid #f7fafc', padding: '6px 0' }}>
            <PeopleListRow name={sort === 'FAMILY_NAME' ? p.familyFirst : p.name} inSrp={p.inSrp} marks={<RoleMarks row={p} isHome={false} />}
              second={p.nucleus && <span style={SUB}>{p.nucleus}</span>} onPick={p.canOpen ? () => onOpenPerson(p) : undefined} />
          </div>
        )}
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
