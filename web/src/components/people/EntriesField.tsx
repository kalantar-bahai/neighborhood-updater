import { useState } from 'react';
import type { AgeCategory } from '@/lib/clusterNotebook';
import {
  ENTRY_YEAR_MAX, ENTRY_YEAR_MIN, draftEntry, emptyDraft, entryText, nameChoices, peopleText, programOrder, sessionChoices,
  sortEntries, validateDraft, yearChoices, type EntryChoice, type EntryDraft, type YearEntry,
} from '@/lib/itemEntries';
import { AGE_LABELS } from '@/lib/people';
import type { FieldNote, ItemEntry, PersonItem } from '@/lib/personEdit';
import { Note } from './FieldNote';
import { fetchEntryChoices, fetchEntryYears } from './api';
import { btn } from './shared';

// An item of entries by year in Edit details (Summer of Service, cluster-notebook #206): a collapsible list, newest year
// first, as year · program · name · session · age category. Adding (owner, 2026-12-02: "providing a way to fill in easily
// would be good"; 2026-12-02 #233: dropdowns, not a button per combination): one entry at a time from year, program,
// name and session dropdowns, each offering what people have that year with how many; "Other…" types a new year, name
// or session. A refused or failed quick fill types name and session. Saved with the form's Save, like contacts.

const LABEL: React.CSSProperties = { fontSize: 13, fontWeight: 600, color: '#2d3748' };
const INPUT: React.CSSProperties = { fontSize: 16, padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e0', width: '100%', boxSizing: 'border-box' };
const COLUMN: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 6 };
const ROW: React.CSSProperties = { display: 'flex', gap: 6, alignItems: 'center' };
const MUTED: React.CSSProperties = { fontSize: 13, color: '#718096' };
const ERROR: React.CSSProperties = { fontSize: 13, color: '#c53030' };
const AGES = Object.keys(AGE_LABELS) as AgeCategory[];
// Years before this one offered for adding, besides those that already have entries.
const RECENT_YEARS = 5;

// years / choices: null while loading; 'none' when quick fill can't be had (then name and session are typed).
type Typing = { year: boolean; name: boolean; session: boolean };
type Adding = { years: number[] | null | 'none'; choices: EntryChoice[] | null | 'none'; draft: EntryDraft; typing: Typing; error: string };
const OTHER = '__other__';

// readOnly (Inspect, Q191): the entries already shown, under the item's name, with nothing to add or remove.
export function EntriesField({ item, entry, disabled, note, ownAge, thisYear, readOnly = false, onChange }: {
  item: PersonItem; entry: ItemEntry | undefined; disabled: boolean; note: FieldNote | null; readOnly?: boolean;
  // The person's own age category, filled in when adding; null when not known.
  ownAge: AgeCategory | null; thisYear: number;
  onChange: (next: ItemEntry) => void;
}) {
  const [open, setOpen] = useState(readOnly);
  const [adding, setAdding] = useState<Adding | null>(null);
  const list = entry ? entry.entries ?? [] : sortEntries(item.entries ?? []);
  // A read-only item with nothing in it isn't shown at all.
  if (!entry && list.length === 0) return null;

  const id = `person-edit-item-${item.definitionId}`;
  const noteId = `${id}-note`;
  const programs = item.options;
  const setList = (next: YearEntry[]) => entry && onChange({ ...entry, entries: sortEntries(next) });

  // Asked in the handlers (no effect): the years, then each chosen year's combinations. An answer is kept only while
  // the adder is still on that year. No list (refused or failed): name and session are typed.
  const loadChoices = (year: number) => {
    void fetchEntryChoices(item.definitionId, year).then(choices =>
      setAdding(a => {
        if (!a || a.draft.year !== String(year)) return a;
        return choices ? { ...a, choices } : { ...a, choices: 'none', typing: { ...a.typing, name: true, session: true } };
      }));
  };
  const startAdding = () => {
    setOpen(true);
    setAdding({ years: null, choices: null, draft: emptyDraft(thisYear, ownAge), typing: { year: false, name: false, session: false }, error: '' });
    void fetchEntryYears(item.definitionId).then(years => setAdding(a => (a ? { ...a, years: years ?? 'none' } : a)));
    loadChoices(thisYear);
  };
  const quick = Array.isArray(adding?.choices) ? adding.choices : null;
  const setDraft = (over: Partial<EntryDraft>, typing: Partial<Typing> = {}) =>
    setAdding(a => (a ? { ...a, draft: { ...a.draft, ...over }, typing: { ...a.typing, ...typing }, error: '' } : a));
  // A new year: its own combinations; the program stays, the name and session start again.
  const changeYear = (value: string, typed: boolean) => {
    const year = Number(value.trim());
    const loads = /^\d{4}$/.test(value.trim()) && year >= ENTRY_YEAR_MIN && year <= ENTRY_YEAR_MAX;
    setAdding(a => (a ? {
      ...a, draft: { ...a.draft, year: value, name: '', session: '' }, error: '',
      typing: { year: typed, name: !loads, session: !loads }, choices: loads ? null : a.choices,
    } : a));
    if (loads) loadChoices(year);
  };
  const add = () => {
    if (!adding) return;
    const problem = validateDraft(adding.draft, programs, list);
    if (problem) { setAdding({ ...adding, error: problem }); return; }
    setList([...list, draftEntry(adding.draft)]);
    setAdding(null);
  };

  const years = yearChoices([
    ...(Array.isArray(adding?.years) ? adding.years : []), ...list.map(e => e.year),
    ...Array.from({ length: RECENT_YEARS }, (_, i) => thisYear - 1 - i),
  ], thisYear);
  const draft = adding?.draft;
  const names = quick && draft ? nameChoices(quick, draft.program) : [];
  const sessions = quick && draft ? sessionChoices(quick, draft.program, draft.name) : [];
  const counted = (text: string, people: number | undefined) => (people === undefined ? text : `${text} (${peopleText(people)})`);
  const typedInput = (key: 'year' | 'name' | 'session', label: string, value: string, numeric: boolean, maxLength: number, onType: (v: string) => void) => (
    <div style={ROW}>
      <input id={`${id}-${key}`} aria-label={label} inputMode={numeric ? 'numeric' : undefined} maxLength={maxLength} value={value} disabled={disabled}
        autoComplete="off" style={INPUT} onChange={ev => onType(ev.target.value)} />
      {quick && (
        <button type="button" disabled={disabled} onClick={() => (key === 'year' ? changeYear(String(thisYear), false) : setDraft({ [key]: '' }, { [key]: false }))}
          style={{ ...btn('white', '#3182ce', '#bee3f8'), whiteSpace: 'nowrap' }}>List</button>
      )}
    </div>
  );

  return (
    <div style={COLUMN}>
      {readOnly ? (
        <div style={LABEL}>{item.name} <span style={{ fontWeight: 400, color: '#718096' }}>· {list.length}</span></div>
      ) : <button type="button" aria-expanded={open} aria-controls={`${id}-list`} aria-describedby={noteId} onClick={() => setOpen(o => !o)}
        style={{ ...LABEL, background: 'none', border: 'none', padding: '4px 0', cursor: 'pointer', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 6 }}>
        <span aria-hidden style={{ fontSize: 11 }}>{open ? '▼' : '▶'}</span>{item.name}
        <span style={{ fontWeight: 400, color: '#718096' }}>· {list.length}</span>
      </button>}
      <Note id={noteId} note={note} />
      {open && (
        <div id={`${id}-list`} style={{ ...COLUMN, paddingLeft: 18 }}>
          {list.length === 0 && <div style={MUTED}>None yet.</div>}
          {list.map((e, i) => {
            const text = entryText(e, programs);
            return (
              <div key={`${text}-${i}`} style={ROW}>
                <span style={{ flexGrow: 1, fontSize: 15, color: '#2d3748', overflowWrap: 'anywhere' }}>{text}</span>
                {entry && (
                  <button type="button" disabled={disabled} aria-label={`Remove ${text}`} onClick={() => setList(list.filter((_, j) => j !== i))}
                    style={{ ...btn('white', '#4a5568', '#cbd5e0'), minWidth: 40 }}>✕</button>
                )}
              </div>
            );
          })}

          {entry && !adding && (
            <button type="button" disabled={disabled} onClick={startAdding} style={{ ...btn('white', '#3182ce', '#bee3f8'), alignSelf: 'flex-start' }}>+ Add entry</button>
          )}

          {entry && adding && draft && (
            <div role="group" aria-label={`Add to ${item.name}`} style={{ ...COLUMN, border: '1px solid #e2e8f0', borderRadius: 8, padding: 10 }}>
              <label htmlFor={`${id}-year`} style={LABEL}>Year</label>
              {adding.typing.year
                ? typedInput('year', 'Year', draft.year, true, 4, v => changeYear(v, true))
                : (
                  <select id={`${id}-year`} value={draft.year} disabled={disabled} style={INPUT}
                    onChange={ev => (ev.target.value === OTHER ? changeYear('', true) : changeYear(ev.target.value, false))}>
                    {years.map(y => <option key={y} value={y}>{y}</option>)}
                    <option value={OTHER}>Other…</option>
                  </select>
                )}

              <label htmlFor={`${id}-program`} style={LABEL}>Program</label>
              <select id={`${id}-program`} value={draft.program} disabled={disabled} style={INPUT}
                onChange={ev => setDraft({ program: ev.target.value, name: '', session: '' }, { name: !quick, session: !quick })}>
                <option value="">Choose…</option>
                {programOrder(programs, quick ?? []).map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
              </select>
              {adding.choices === null && <div style={MUTED}>Loading what people have for {draft.year}…</div>}

              {draft.program && (
                <>
                  <label htmlFor={`${id}-name`} style={LABEL}>Name</label>
                  {adding.typing.name
                    ? typedInput('name', 'Name', draft.name, false, 40, v => setDraft({ name: v, session: '' }, { session: !quick || adding.typing.session }))
                    : (
                      <select id={`${id}-name`} value={draft.name} disabled={disabled} style={INPUT}
                        onChange={ev => (ev.target.value === OTHER ? setDraft({ name: '', session: '' }, { name: true }) : setDraft({ name: ev.target.value, session: '' }, { session: false }))}>
                        <option value="">{counted('(no name)', names.find(n => n.value === null)?.people)}</option>
                        {names.filter(n => n.value !== null).map(n => <option key={n.value} value={n.value!}>{counted(n.value!, n.people)}</option>)}
                        <option value={OTHER}>Other…</option>
                      </select>
                    )}

                  <label htmlFor={`${id}-session`} style={LABEL}>Session</label>
                  {adding.typing.session || adding.typing.name
                    ? typedInput('session', 'Session', draft.session, true, 2, v => setDraft({ session: v }))
                    : (
                      <select id={`${id}-session`} value={draft.session} disabled={disabled} style={INPUT}
                        onChange={ev => (ev.target.value === OTHER ? setDraft({ session: '' }, { session: true }) : setDraft({ session: ev.target.value }))}>
                        <option value="">{counted('(no session)', sessions.find(x => x.value === null)?.people)}</option>
                        {sessions.filter(x => x.value !== null).map(x => <option key={x.value} value={String(x.value)}>{counted(`Session ${x.value}`, x.people)}</option>)}
                        <option value={OTHER}>Other…</option>
                      </select>
                    )}

                  <label htmlFor={`${id}-age`} style={LABEL}>Age category</label>
                  <select id={`${id}-age`} value={draft.ageCategory} disabled={disabled} style={INPUT}
                    onChange={ev => setDraft({ ageCategory: ev.target.value as AgeCategory | '' })}>
                    <option value="">{ownAge ? `Their own (${AGE_LABELS[ownAge]})` : 'Their own'}</option>
                    {AGES.map(a => <option key={a} value={a}>{AGE_LABELS[a]}</option>)}
                  </select>
                </>
              )}

              {adding.error && <div role="alert" style={ERROR}>{adding.error}</div>}
              <div style={{ ...ROW, flexWrap: 'wrap' }}>
                <button type="button" disabled={disabled || !draft.program} onClick={add}
                  style={{ ...btn('#3182ce', 'white'), opacity: disabled || !draft.program ? 0.6 : 1 }}>Add</button>
                <button type="button" disabled={disabled} onClick={() => setAdding(null)} style={btn('white', '#4a5568', '#cbd5e0')}>Cancel</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
