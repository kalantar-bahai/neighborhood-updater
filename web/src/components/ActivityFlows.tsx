'use client';

import { useEffect, useState } from 'react';
import type { Activity, ActivityRole, ActivityTypeCode, StudyItem } from '@/lib/clusterNotebook';
import { DateField, facilitatorWords, FlowScreen, localToday, ownerBody, ownerParam, participantWords, type ActivityChangeBody, type Send } from '@kalantar-bahai/activity-ui';
import {
  completionChoices, continuingChoices, defaultNextStart, hiddenCompletionLine, hiddenContinuingLine, itemPeople, nextItemChoices, validateCompletion,
  type CompletionChoice,
} from '@/lib/activityEdit';
import { apiFetch, readJsonLenient } from '@/lib/apiClient';
import PersonSearch from './PersonSearch';
import type { OwnerShown } from '@/lib/participation';


const FIELD: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, color: '#2d3748' };
const INPUT: React.CSSProperties = { fontSize: 16, padding: '8px 10px', border: '1px solid #a0aec0', borderRadius: 6, minHeight: 44, boxSizing: 'border-box' };
const ROW: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, fontSize: 15, color: '#2d3748' };
const NOTE: React.CSSProperties = { fontSize: 12, color: '#718096' };
const LINK: React.CSSProperties = { background: 'none', border: 'none', padding: '8px 0', textAlign: 'left', color: '#2b6cb0', fontSize: 14, cursor: 'pointer', minHeight: 44 };
const HEAD: React.CSSProperties = { fontSize: 13, fontWeight: 600, color: '#4a5568', textTransform: 'uppercase', letterSpacing: 0.3 };


const noun = (a: Activity) => (a.activityType === 'cc' ? 'class' : a.activityType === 'jyg' ? 'group' : 'circle');

// Someone added on the "who completed" step: took part but wasn't recorded.
type Added = { id: string; name: string; role: ActivityRole };

// "Who completed it", shared by completing an item and correcting a completed one: tick boxes for people with a
// record here, read-only rows for the rest, the people the user can't see, and "+ Add … who wasn't recorded".
function WhoCompleted({ owner, code, item, choices, ticks, setTick, added, setAdded, others, teachers, withTeachers, allowNew }: {
  allowNew: boolean; code: ActivityTypeCode; owner: OwnerShown; item: string; choices: CompletionChoice[]; ticks: Record<string, boolean>; setTick: (key: string, on: boolean) => void;
  added: Added[]; setAdded: (a: Added[]) => void; others: number; teachers: string[]; withTeachers: boolean;
}) {
  const [searching, setSearching] = useState<ActivityRole | null>(null);
  const known = new Set([...choices.map(c => c.key), ...added.map(a => a.id)]);
  const kids = added.filter(a => a.role === 'PARTICIPANT');
  const hidden = hiddenCompletionLine(others);
  return (
    <>
      <div style={{ fontSize: 14, color: '#4a5568' }}>
        {withTeachers
          ? <>Everyone who took part during {item}, including those no longer coming. Untick anyone who did not complete it.</>
          : <>Everyone recorded in {item}. Tick those who completed it and untick those who did not.</>}
      </div>
      <div>
        {choices.map(c => (
          <label key={c.key} style={ROW}>
            {c.readOnly
              ? <span aria-hidden style={{ width: 20, textAlign: 'center' }}>✓</span>
              : <input type="checkbox" checked={ticks[c.key] ?? c.done} onChange={e => setTick(c.key, e.target.checked)} style={{ width: 20, height: 20 }} />}
            <span style={{ display: 'flex', flexDirection: 'column' }}>
              <span>{c.name}</span>
              {c.note && <span style={NOTE}>{c.note}</span>}
            </span>
          </label>
        ))}
        {kids.map(a => (
          <label key={a.id} style={ROW}>
            <input type="checkbox" checked={ticks[a.id] ?? true} onChange={e => setTick(a.id, e.target.checked)} style={{ width: 20, height: 20 }} />
            <span style={{ display: 'flex', flexDirection: 'column' }}><span>{a.name}</span><span style={NOTE}>added now</span></span>
          </label>
        ))}
        {hidden && <div style={{ ...NOTE, fontSize: 13, padding: '6px 0' }}>{hidden}</div>}
      </div>
      {searching === 'PARTICIPANT'
        ? <ActivityPersonSearch owner={owner} allowNew={allowNew} onCancel={() => setSearching(null)}
            onPick={p => { if (!known.has(p.id)) setAdded([...added, { id: p.id, name: p.name, role: 'PARTICIPANT' }]); setSearching(null); }} />
        : <button type="button" style={LINK} onClick={() => setSearching('PARTICIPANT')}>+ Add {participantWords(code).a} who took part but wasn&apos;t recorded</button>}
      {withTeachers && (
        <div>
          <div style={HEAD}>{facilitatorWords(code).Many} during {item}</div>
          {[...teachers, ...added.filter(a => a.role === 'FACILITATOR').map(a => `${a.name} (added now)`)].map(t => <div key={t} style={{ ...ROW, minHeight: 32 }}>{t}</div>)}
          {searching === 'FACILITATOR'
            ? <ActivityPersonSearch owner={owner} allowNew={allowNew} onCancel={() => setSearching(null)}
                onPick={p => { if (!known.has(p.id)) setAdded([...added, { id: p.id, name: p.name, role: 'FACILITATOR' }]); setSearching(null); }} />
            : <button type="button" style={LINK} onClick={() => setSearching('FACILITATOR')}>+ Add {facilitatorWords(code).a} who wasn&apos;t recorded</button>}
        </div>
      )}
    </>
  );
}

// One person under Continuing: a tick box, or a read-only row for someone SRP holds only by name (they continue;
// coordinator 2026-12-03).
function ContinuingRow({ k, on, set }: { k: { key: string; name: string }; on: boolean; set: (on: boolean) => void }) {
  if (k.key.startsWith('srp:')) {
    return <div style={ROW}><span aria-hidden style={{ width: 20, textAlign: 'center' }}>✓</span><span>{k.name} <span style={NOTE}>(continues; change it in SRP)</span></span></div>;
  }
  return (
    <label style={ROW}>
      <input type="checkbox" checked={on} onChange={e => set(e.target.checked)} style={{ width: 20, height: 20 }} />
      <span>{k.name}</span>
    </label>
  );
}

// Complete <item> (#259): 1 the date (default today) → 2 who completed it → 3 what comes next (default the item
// after it, starting the next day; who continues), Save, or "The class ends instead". A study circle stops after step
// 2: completing its book ends it.
export function CompleteFlow({ owner, activity, send, onClose }: { owner: OwnerShown; activity: Activity; send: Send; onClose: () => void }) {
  const ownerQ = ownerParam(owner);
  const item = activity.currentStudyItem!;
  const itemName = item.name ?? 'this';
  const isCircle = activity.activityType === 'sc';
  const steps = isCircle ? 2 : 3;
  const today = localToday(new Date());
  const people = itemPeople(item.participants);
  const choices = completionChoices(people);

  const [step, setStep] = useState(1);
  const [completedOn, setCompletedOn] = useState(today);
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const [added, setAdded] = useState<Added[]>([]);
  const [studyItems, setStudyItems] = useState<StudyItem[] | null>(null);
  const [nextItem, setNextItem] = useState<string | null>(null);
  const [nextStart, setNextStart] = useState<string | null>(null);
  const [continuing, setContinuing] = useState<Record<string, boolean>>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const dirty = step > 1 || completedOn !== today || Object.keys(ticks).length > 0 || added.length > 0;

  useEffect(() => {
    if (isCircle) return;
    apiFetch(`/api/activities?${ownerQ}&type=${activity.activityType}&items=1`)
      .then(r => readJsonLenient(r, "Couldn't load the list of grades and texts."))
      .then(d => setStudyItems(d.studyItems), (e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, [ownerQ, activity.activityType, isCircle]);

  const next = nextItemChoices((studyItems ?? []).map(i => ({ id: i.name, name: i.name })), item.name);
  const chosenNext = nextItem ?? next.defaultId;
  const start = nextStart ?? defaultNextStart(completedOn, today);
  const carry = continuingChoices(people);
  const carryTeachers = continuingChoices(itemPeople(item.facilitators));
  // People the user can't see continue (coordinator 2026-12-03, as SRP does); counted from the current roster.
  const hiddenCarry = hiddenContinuingLine(activity.participants.others);

  function body(withNext: boolean): ActivityChangeBody {
    const marks = [
      ...choices.filter(c => !c.readOnly).map(c => ({ individualId: c.key, completed: ticks[c.key] ?? c.done })),
      ...added.filter(a => a.role === 'PARTICIPANT').map(a => ({ individualId: a.id, completed: ticks[a.id] ?? true })),
    ];
    return {
      ...ownerBody(owner), action: 'complete', activityId: activity.id, endDate: completedOn, marks,
      addedBefore: added.map(a => ({ individualId: a.id, role: a.role })),
      next: withNext && chosenNext
        // Teachers and children ticked under Continuing (confirmed with cluster-notebook 2026-12-03: ids of any role;
        // anyone current not listed stops). People the user can't see, and people SRP holds only by name, always continue.
        ? { studyItem: chosenNext, startDate: start, continuing: [...carryTeachers, ...carry].filter(k => continuing[k.key] ?? k.on).map(k => k.key).filter(k => !k.startsWith('srp:')) }
        : null,
    };
  }

  async function save(withNext: boolean) {
    const problem = validateCompletion({ completedOn, today, nextStart: withNext ? start : undefined });
    if (problem) { setError(problem); return; }
    if (withNext && !chosenNext) { setError('Choose what comes next.'); return; }
    setSaving(true);
    const refused = await send(body(withNext));
    setSaving(false);
    if (refused) setError(refused); else onClose();
  }

  const title = `Complete ${itemName}`;
  const back = () => { setError(''); if (step === 1) onClose(); else setStep(step - 1); };

  if (step === 1) {
    return (
      <FlowScreen title={title} step={{ at: 1, of: steps }} onBack={back} error={error} dirty={dirty}
        primary={{ label: 'Next: who completed it', onClick: () => {
          const problem = validateCompletion({ completedOn, today });
          if (problem) setError(problem); else { setError(''); setStep(2); }
        } }}>
        <DateField label={`Date ${itemName} was completed`} value={completedOn} onChange={setCompletedOn} hint="Defaults to today." />
      </FlowScreen>
    );
  }
  if (step === 2) {
    return (
      <FlowScreen title={title} step={{ at: 2, of: steps }} onBack={back} error={error} dirty={dirty}
        primary={isCircle
          ? { label: saving ? 'Saving…' : `Save: ${itemName} completed, the circle ends`, onClick: () => void save(false), disabled: saving }
          : { label: 'Next: what happens now', onClick: () => { setError(''); setStep(3); } }}>
        <WhoCompleted owner={owner} code={activity.activityType} item={itemName} choices={choices} ticks={ticks} setTick={(k, on) => setTicks({ ...ticks, [k]: on })}
          added={added} setAdded={setAdded} others={item.participants.others}
          teachers={itemPeople(item.facilitators).map(p => p.name)} withTeachers allowNew={activity.canAddPeopleNotInSrp} />
      </FlowScreen>
    );
  }
  return (
    <FlowScreen title={title} step={{ at: 3, of: steps }} onBack={back} error={error} dirty={dirty}
      primary={{ label: saving ? 'Saving…' : 'Save', onClick: () => void save(true), disabled: saving || !studyItems }}
      secondary={{ label: `The ${noun(activity)} ends instead`, onClick: () => void save(false), disabled: saving }}>
      <label style={FIELD}>
        Next, studying
        <select value={chosenNext ?? ''} onChange={e => setNextItem(e.target.value)} style={INPUT} disabled={!studyItems}>
          {!studyItems && <option value="">Loading…</option>}
          {next.options.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
      </label>
      <DateField label="Starting" value={start} onChange={setNextStart} />
      <div>
        <div style={HEAD}>Continuing</div>
        <div style={{ ...NOTE, fontSize: 13, fontWeight: 600, margin: '8px 0 0' }}>{facilitatorWords(activity.activityType).Many}</div>
        {carryTeachers.length === 0 && <div style={NOTE}>No {facilitatorWords(activity.activityType).one} is current.</div>}
        {carryTeachers.map(k => <ContinuingRow key={k.key} k={k} on={continuing[k.key] ?? k.on} set={on => setContinuing({ ...continuing, [k.key]: on })} />)}
        <div style={{ ...NOTE, fontSize: 13, fontWeight: 600, margin: '8px 0 0' }}>{participantWords(activity.activityType).Many}</div>
        {carry.length === 0 && !hiddenCarry && <div style={NOTE}>No one is current.</div>}
        {carry.map(k => <ContinuingRow key={k.key} k={k} on={continuing[k.key] ?? k.on} set={on => setContinuing({ ...continuing, [k.key]: on })} />)}
        {hiddenCarry && <div style={{ ...NOTE, fontSize: 13, padding: '6px 0' }}>{hiddenCarry}</div>}
      </div>
    </FlowScreen>
  );
}

// Suspend (#259): what it does, the date, and a red button. It adds #suspended, ends the current item without marking anyone completed (people
// SRP lists without a record here keep SRP's default, completed; cluster-notebook 2026-12-03) and ends the activity.
export function SuspendFlow({ owner, activity, send, onClose }: { owner: OwnerShown; activity: Activity; send: Send; onClose: () => void }) {
  const today = localToday(new Date());
  const [date, setDate] = useState(today);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const what = noun(activity);
  const itemName = activity.currentStudyItem?.name;
  async function save() {
    const problem = validateCompletion({ completedOn: date, today });
    if (problem) { setError(problem); return; }
    setSaving(true);
    const refused = await send({ ...ownerBody(owner), action: 'suspend', activityId: activity.id, endDate: date });
    setSaving(false);
    if (refused) setError(refused); else onClose();
  }
  return (
    <FlowScreen title={`Suspend ${what}`} onBack={onClose} error={error} dirty={date !== today}
      primary={{ label: saving ? 'Saving…' : `Suspend ${what}`, onClick: () => void save(), disabled: saving, danger: true }}>
      <div style={{ fontSize: 14, color: '#2d3748', lineHeight: 1.6 }}>
        <strong>Suspending this {what} will:</strong>
        <div>• add #suspended to its comments</div>
        {itemName && <div>• end {itemName} without marking anyone as completed ({participantWords(activity.activityType).many} SRP holds only by name keep SRP&apos;s mark)</div>}
        <div>• mark the {what} completed</div>
      </div>
      <DateField label="Date" value={date} onChange={setDate} />
    </FlowScreen>
  );
}

// Correct a completed item's marks (#259; coordinator 2026-12-03: "never assume the data is up to date"): the same
// "who completed" screen, for participants only. Each changed mark, and each child added, is one change to SRP.
// Confirmed with cluster-notebook 2026-12-03: a mark for someone not on the item adds them; `current` means nothing
// on a completed item.
export function CorrectFlow({ owner, activity, itemIndex, send, onClose }: { owner: OwnerShown; activity: Activity; itemIndex: number; send: Send; onClose: () => void }) {
  const item = activity.completedStudyItems[itemIndex];
  const itemName = item.name ?? 'this';
  const choices = completionChoices(itemPeople(item.participants).map(p => ({ ...p, current: true })))
    .map((c, i) => (c.readOnly ? c : { ...c, done: item.participants.people[i].completed ?? true }));
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const [added, setAdded] = useState<Added[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function save() {
    const changes = [
      ...choices.filter(c => !c.readOnly && ticks[c.key] !== undefined && ticks[c.key] !== c.done).map(c => ({ id: c.key, completed: ticks[c.key] })),
      ...added.map(a => ({ id: a.id, completed: ticks[a.id] ?? true })),
    ];
    if (changes.length === 0) { onClose(); return; }
    setSaving(true);
    for (const c of changes) {
      const refused = await send({
        ...ownerBody(owner), action: 'correct', activityId: activity.id, studyItem: item.name!, itemStartDate: item.startDate!, individualId: c.id, completed: c.completed,
      });
      if (refused) { setSaving(false); setError(refused); return; }
    }
    setSaving(false);
    onClose();
  }
  return (
    <FlowScreen title={`Correct ${itemName}`} onBack={onClose} error={error} dirty={Object.keys(ticks).length > 0 || added.length > 0}
      primary={{ label: saving ? 'Saving…' : 'Save', onClick: () => void save(), disabled: saving }}>
      <WhoCompleted owner={owner} code={activity.activityType} item={itemName} choices={choices} ticks={ticks} setTick={(k, on) => setTicks({ ...ticks, [k]: on })}
        added={added} setAdded={a => setAdded(a.filter(x => x.role === 'PARTICIPANT'))} others={item.participants.others}
        teachers={[]} withTeachers={false} allowNew={activity.canAddPeopleNotInSrp} />
    </FlowScreen>
  );
}

// The person search for activities. With allowNew (cluster-notebook #235: Activity.canAddPeopleNotInSrp or
// Nucleus.activityPeopleNotInSrpAllowed), someone not found is added with the one Add person form (Q195), asking for
// what SRP needs (require 'srp'); without it, only people already in SRP can be found and added (#259).
export function ActivityPersonSearch({ owner, allowNew, onPick, onCancel, placeholder = 'Search everyone in the cluster' }: {
  owner: OwnerShown; allowNew: boolean; onPick: (p: { id: string; name: string }) => void; onCancel?: () => void; placeholder?: string;
}) {
  return (
    <PersonSearch at={owner} hiddenIds={[]} allowCreate={allowNew} require="srp"
      placeholder={placeholder} onCancel={onCancel} onPick={p => onPick({ id: p.id, name: p.name })} />
  );
}
