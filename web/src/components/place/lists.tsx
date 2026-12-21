import { useState } from 'react';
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
import PlaceList, { LIST_ROW, MUTED, useSettled } from './PlaceList';
import PlaceFamilyPicker from './PlaceFamilyPicker';
import { sendJson, readJsonLenient } from '@/lib/apiClient';
import { moveConfirmText } from '@/lib/households';

// What opens in the person popup, the one Home's search uses.
export type OpenPerson = { id: string; name: string; nucleus: string | null; householdSize: number; inSrp: boolean };
// refreshKey: see PlaceList.
type Props = { placeId: string; show: PlaceShow; refreshKey: number; onOpenPerson: (p: OpenPerson) => void };

const SUB: React.CSSProperties = { display: 'block', fontSize: 12, color: '#718096' };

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

export function PlaceFamilies({ place, show, refreshKey, onOpenPerson, onChanged }: Omit<Props, 'placeId'> & { place: PlaceData; onChanged: () => void }) {
  const [filter, setFilter] = useState('all');
  const [age, setAge] = useState('all');
  const [sort, setSort] = useState('NAME');
  const [text, setText, search] = useSettled();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [changing, setChanging] = useState<Record<string, boolean>>({});
  const [picker, setPicker] = useState<Picker | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // One change, sent as from this place: cluster-notebook checks each person (#538). Then the list is read again.
  async function run(key: string, body: Record<string, unknown>, personName?: string) {
    setBusy(key); setErrors(e => ({ ...e, [key]: '' }));
    try {
      await readJsonLenient(await sendJson('/api/families', 'POST', { place: place.id, ...(personName ? { personName } : {}), ...body }), 'Could not save that change.');
    } catch (e: unknown) {
      setErrors(prev => ({ ...prev, [key]: e instanceof Error ? e.message : String(e) }));
    }
    setBusy(null);
    onChanged();
  }

  function pick(p: PlacePerson) {
    if (!picker) return;
    if (picker.mode === 'start') { setPicker({ mode: 'with', contact: p }); return; }
    setPicker(null);
    if (picker.mode === 'with') { void run(NEW, { action: 'create', contactId: picker.contact.id, memberIds: [p.id] }); return; }
    const f = picker.family;
    if (p.household && !window.confirm(moveConfirmText(p.name, p.household.title))) return;
    void run(f.id, { action: 'add', householdId: f.id, individualId: p.id, ...(p.household ? { fromHouseholdId: p.household.id } : {}) }, p.name);
  }

  return (
    <>
      <PeopleListBar search={text} onSearch={setText}
        filters={[
          { label: 'Filter families', value: filter, options: PLACE_FILTERS, onChange: setFilter },
          { label: 'Filter by age', value: age, options: AGE_FILTERS, onChange: setAge },
          { label: 'Sort families', value: sort, options: FAMILY_SORTS, onChange: setSort },
        ]}
        action={place.canStartFamily && <button type="button" onClick={() => setPicker({ mode: 'start' })} style={btn('#3182ce', 'white')}>Start a family</button>} />
      {errors[NEW] && <div role="alert" style={{ color: '#c53030', fontSize: 13 }}>{errors[NEW]}</div>}
      <PlaceList<PlaceFamily> placeId={place.id} refreshKey={refreshKey} query={{ kind: 'families', ...show, search, sort, finished: false, filter, age }}
        none={search || filter !== 'all' || age !== 'all' ? 'No matches.' : 'None.'}>
        {f => {
          const hidden = hiddenText(f.hidden);
          const editing = f.canChange && !!changing[f.id];
          const isBusy = busy === f.id;
          return (
            <div key={f.id} style={{ borderBottom: '1px solid #edf2f7' }}>
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <button type="button" aria-expanded={!!open[f.id]} onClick={() => setOpen(o => ({ ...o, [f.id]: !o[f.id] }))}
                  style={{ ...LIST_ROW, borderBottom: 'none', display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', flex: 1, minWidth: 0 }}>
                  <span aria-hidden style={{ fontSize: 11, color: '#4a5568' }}>{open[f.id] ? '▼' : '▶'}</span>
                  <span style={{ flex: 1, minWidth: 0 }}>{f.title}
                    {(f.address || f.nucleus) && <span style={SUB}>{[f.address, f.nucleus].filter(Boolean).join(' · ')}</span>}
                  </span>
                  <span style={{ fontSize: 11, color: '#4a5568', background: '#edf2f7', borderRadius: 8, padding: '1px 6px', whiteSpace: 'nowrap' }}>{sizeText(f.size)}</span>
                </button>
                {/* Only a family all in no nucleus, for whoever may: one in a nucleus is changed from there. */}
                {f.canChange && (
                  <button type="button" aria-label={`Change ${f.title}`} aria-pressed={editing} title={`Change ${f.title}`}
                    onClick={() => { setChanging(c => ({ ...c, [f.id]: !c[f.id] })); setOpen(o => ({ ...o, [f.id]: true })); }}
                    style={{ minWidth: 44, minHeight: 44, background: 'none', border: 'none', cursor: 'pointer', color: editing ? '#2b6cb0' : '#4a5568', fontSize: 16 }}>✎</button>
                )}
              </div>
              {(open[f.id] || editing) && (
                <div style={{ padding: '0 4px 10px 23px', fontSize: 13, color: '#4a5568' }}>
                  {f.members.map(m => {
                    const name = <>{m.isContact ? '★ ' : ''}<PersonName name={m.name} inSrp={m.inSrp} /></>;
                    const removable = f.size <= 1 || !m.isContact;
                    return (
                      <div key={m.id}>
                        {m.canOpen
                          ? <button type="button" onClick={() => onOpenPerson({ id: m.id, name: m.name, nucleus: null, householdSize: f.size, inSrp: m.inSrp })}
                              style={{ display: 'block', width: '100%', minHeight: 44, padding: 0, background: 'none', border: 'none', font: 'inherit', color: '#2b6cb0', textAlign: 'left', cursor: 'pointer' }}>{name}</button>
                          : <div style={{ padding: '2px 0' }}>{name}</div>}
                        {editing && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                            {!m.isContact && <button type="button" disabled={isBusy} style={SMALL}
                              onClick={() => void run(f.id, { action: 'contact', householdId: f.id, individualId: m.id }, m.name)}>Make contact</button>}
                            <button type="button" disabled={isBusy || !removable} style={SMALL}
                              onClick={() => void run(f.id, { action: 'remove', householdId: f.id, individualId: m.id }, m.name)}>Remove</button>
                            {!removable && <span style={{ fontSize: 12, color: '#718096' }}>To remove {m.name}, make someone else the contact first.</span>}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {hidden && <div style={{ ...MUTED, marginTop: 2 }}>{hidden}</div>}
                  {editing && (
                    <button type="button" disabled={isBusy} style={{ ...SMALL, marginTop: 6 }}
                      onClick={() => setPicker({ mode: 'add', family: f })}>Add someone…</button>
                  )}
                  {errors[f.id] && <div role="alert" style={{ color: '#c53030', marginTop: 6 }}>{errors[f.id]}</div>}
                </div>
              )}
            </div>
          );
        }}
      </PlaceList>
      {picker && (
        <PlaceFamilyPicker placeId={place.id} onClose={() => setPicker(null)} onPick={pick}
          title={picker.mode === 'add' ? 'Add someone' : picker.mode === 'with' ? `Start a family with ${picker.contact.name}` : 'Start a family'}
          note={picker.mode === 'add' ? undefined : picker.mode === 'start' ? 'Choose the family’s contact. Only people not yet in a family can be chosen.' : 'Only people not yet in a family can be chosen.'}
          taken={p => (picker.mode === 'add' ? p.household?.id === picker.family.id : p.household !== null || (picker.mode === 'with' && p.id === picker.contact.id))} />
      )}
    </>
  );
}

// Who the family picker is choosing: a new family's contact, then who joins them; or someone to add to a family.
type Picker = { mode: 'start' } | { mode: 'with'; contact: PlacePerson } | { mode: 'add'; family: PlaceFamily };
const NEW = '';
const SMALL: React.CSSProperties = { ...btn('white', '#2a4365', '#cbd5e0'), minHeight: 44 };
const FAMILY_SORTS = [{ key: 'NAME', label: 'By name' }, { key: 'ADDRESS', label: 'By address' }];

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
