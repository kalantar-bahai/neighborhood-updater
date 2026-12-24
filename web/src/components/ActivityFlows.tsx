'use client';

import { useEffect, useState } from 'react';
import type { Activity, ActivityRole, ActivityTypeCode, StudyItem } from '@/lib/clusterNotebook';
import { facilitatorWords, participantWords } from '@/lib/activityView';
import type { ActivityChangeBody } from '@/lib/activityChangeBody';
import {
  completionChoices, continuingChoices, defaultNextStart, hiddenCompletionLine, hiddenContinuingLine, itemPeople, localToday, nextItemChoices, validateCompletion,
  type CompletionChoice,
} from '@/lib/activityEdit';
import { apiFetch, readJsonLenient } from '@/lib/apiClient';
import { formatDate } from '@/lib/people';
import FlowScreen from './FlowScreen';
import PersonSearch from './PersonSearch';
import type { OwnerShown } from '@/lib/participation';
import { areaChoiceBody, ownerBody, ownerName, ownerParam } from '@/lib/activityOwner';

// Sends one change; resolves to the words of a refusal, or null when it went through.
export type Send = (body: ActivityChangeBody) => Promise<string | null>;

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

function DateField({ label, value, onChange, hint }: { label: string; value: string; onChange: (v: string) => void; hint?: string }) {
  return (
    <label style={FIELD}>
      {label}
      <input type="date" value={value} onChange={e => onChange(e.target.value)} style={INPUT} />
      {hint && <span style={NOTE}>{hint}</span>}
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

// People picked for a new activity: a list with "−", and the cluster search.
function PickPeople({ owner, people, setPeople, what, allowNew }: { allowNew: boolean; owner: OwnerShown; people: { id: string; name: string }[]; setPeople: (p: { id: string; name: string }[]) => void; what: string }) {
  return (
    <>
      {people.length === 0 && <div style={NOTE}>No {what} yet.</div>}
      {people.map(p => (
        <div key={p.id} style={{ ...ROW, justifyContent: 'space-between' }}>
          <span>{p.name}</span>
          <button type="button" aria-label={`Remove ${p.name}`} onClick={() => setPeople(people.filter(x => x.id !== p.id))}
            style={{ width: 36, height: 36, borderRadius: 18, border: '1px solid #cbd5e0', background: 'white', fontSize: 20, cursor: 'pointer' }}>−</button>
        </div>
      ))}
      <ActivityPersonSearch owner={owner} allowNew={allowNew}
        onPick={p => { if (!people.some(x => x.id === p.id)) setPeople([...people, { id: p.id, name: p.name }]); }} />
    </>
  );
}

// "+ New <type>" from the list page (#259): 1 where and when, and what it studies → 2 tutors, teachers or animators → 3 participants
// → 4 review, Save. It is created at the page's nucleus, or at a locality in no nucleus (#538): a cluster's page asks
// which of its localities first. cluster-notebook sends it to SRP and it appears once SRP confirms it.
// area (#550): an Area's page. Where it goes: one of the nuclei it includes; else, on a locality Area, its locality
// (localityName); on a cluster Area one of its cluster's localities must be chosen.
export type AreaPlaces = { nuclei: string[]; localityName: string | null; localities: { id: string; name: string }[] | null };
export function CreateFlow({ owner, code, singular, send, onClose, allowNew, localities, area }: {
  owner: OwnerShown; code: 'cc' | 'jyg' | 'sc'; singular: string; send: Send; onClose: () => void; allowNew: boolean;
  localities?: { id: string; name: string }[]; area?: AreaPlaces;
}) {
  const [areaChoice, setAreaChoice] = useState('');
  const clusterArea = Boolean(area?.localities);
  const areaBody = area && 'nucleus' in owner ? areaChoiceBody(areaChoice, owner, clusterArea) : null;
  const [step, setStep] = useState(1);
  const [localityId, setLocalityId] = useState(localities?.length === 1 ? localities[0].id : '');
  const locality = localities?.find(l => l.id === localityId);
  const areaWhere = areaBody && ('nucleus' in areaBody ? (areaChoice ? areaBody.nucleus : area?.localityName) : area?.localities?.find(l => l.id === areaBody.place)?.name);
  const where = locality?.name ?? areaWhere ?? ownerName(owner);
  const ownerQ = ownerParam(owner);
  const [start, setStart] = useState(localToday(new Date()));
  const [studyItems, setStudyItems] = useState<StudyItem[] | null>(null);
  const [studyItem, setStudyItem] = useState('');
  const [teachers, setTeachers] = useState<{ id: string; name: string }[]>([]);
  const [participants, setParticipants] = useState<{ id: string; name: string }[]>([]);
  const [startedOn] = useState(start);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch(`/api/activities?${ownerQ}&type=${code}&items=1`)
      .then(r => readJsonLenient(r, "Couldn't load the list of grades, texts and books."))
      .then(d => setStudyItems(d.studyItems), (e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, [ownerQ, code]);
  const chosen = studyItem || studyItems?.[0]?.name || '';
  const studies = code === 'cc' ? 'Grade' : code === 'jyg' ? 'Text' : 'Book';
  const title = `New ${singular.toLowerCase()}`;
  const back = () => { setError(''); if (step === 1) onClose(); else setStep(step - 1); };

  async function save() {
    setSaving(true);
    const refused = await send({ ...(areaBody ?? ownerBody(owner)), ...(locality ? { locality: locality.id } : {}), action: 'create', activityType: code, startDate: start, studyItem: chosen, facilitators: teachers.map(t => t.id), participants: participants.map(p => p.id) });
    setSaving(false);
    if (refused) setError(refused); else onClose();
  }

  const nextStep = () => {
    if (step === 1 && localities && !locality) { setError('Choose the locality.'); return; }
    if (step === 1 && area && !areaBody) { setError('Choose one of its nuclei or a locality.'); return; }
    if (step === 1 && !start) { setError('Enter the start date.'); return; }
    if (step === 1 && !chosen) { setError(`Choose a ${studies.toLowerCase()}.`); return; }
    setError('');
    setStep(step + 1);
  };
  const words = facilitatorWords(code);
  const labels = [`Next: ${words.many}`, 'Next: participants', 'Next: review'];
  const primary = step < 4
    ? { label: labels[step - 1], onClick: nextStep }
    : { label: saving ? 'Saving…' : 'Save', onClick: () => void save(), disabled: saving };
  return (
    <FlowScreen title={title} step={{ at: step, of: 4 }} onBack={back} error={error} primary={primary}
      dirty={step > 1 || start !== startedOn || (localities?.length !== 1 && localityId !== '') || areaChoice !== '' || studyItem !== '' || teachers.length > 0 || participants.length > 0}>
      {step === 1 && (
        <>
          {area ? (
            <label style={FIELD}>
              Where
              <select value={areaChoice} onChange={e => setAreaChoice(e.target.value)} style={INPUT}>
                <option value="">{area.localityName ?? 'Choose…'}</option>
                <optgroup label="Nuclei">{area.nuclei.map(n => <option key={n} value={`nucleus:${n}`}>{n}</option>)}</optgroup>
                {area.localities && <optgroup label="Localities">{area.localities.map(l => <option key={l.id} value={`locality:${l.id}`}>{l.name}</option>)}</optgroup>}
              </select>
            </label>
          ) : localities && localities.length > 1 ? (
            <label style={FIELD}>
              Locality
              <select value={localityId} onChange={e => setLocalityId(e.target.value)} style={INPUT}>
                <option value="">Choose…</option>
                {localities.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </label>
          ) : <div style={{ fontSize: 15, color: '#2d3748' }}>{singular} at <strong>{where}</strong></div>}
          <DateField label="Start date" value={start} onChange={setStart} />
          <label style={FIELD}>
            {studies}
            <select value={chosen} onChange={e => setStudyItem(e.target.value)} style={INPUT} disabled={!studyItems}>
              {!studyItems && <option value="">Loading…</option>}
              {(studyItems ?? []).map(i => <option key={i.name} value={i.name}>{i.title && i.title !== i.name ? `${i.name} · ${i.title}` : i.name}</option>)}
            </select>
          </label>
        </>
      )}
      {step === 2 && <><div style={HEAD}>{words.Many}</div><PickPeople owner={owner} people={teachers} setPeople={setTeachers} what={words.many} allowNew={allowNew} /></>}
      {step === 3 && <><div style={HEAD}>Participants</div><PickPeople owner={owner} people={participants} setPeople={setParticipants} what="participants" allowNew={allowNew} /></>}
      {step === 4 && (
        <div style={{ fontSize: 15, color: '#2d3748', lineHeight: 1.7 }}>
          <strong>{chosen}</strong>
          <div>{where} · starts {formatDate(start)}</div>
          <div>{words.Many}: {teachers.map(t => t.name).join(', ') || 'none yet'}</div>
          <div>Participants: {participants.map(p => p.name).join(', ') || 'none yet'}</div>
        </div>
      )}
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
