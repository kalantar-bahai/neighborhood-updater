import { useState } from 'react';
import type { AgeCategory } from '@/lib/clusterNotebook';
import {
  choiceEntry, draftEntry, emptyDraft, entryText, sameEntry, sortEntries, validateDraft, yearChoices,
  type EntryChoice, type EntryDraft, type YearEntry,
} from '@/lib/itemEntries';
import { AGE_LABELS } from '@/lib/people';
import type { FieldNote, ItemEntry, PersonItem } from '@/lib/personEdit';
import { Note } from './FieldNote';
import { fetchEntryChoices, fetchEntryYears } from './api';
import { btn } from './shared';

// An item of entries by year in Edit details (Summer of Service, cluster-notebook #206): a collapsible list, newest year
// first, as year · program · name · session · age category. Adding (owner, 2026-12-02: "providing a way to fill in easily
// would be good"): pick the year, tap a combination people already have, check the age category, Add. "Other…" types
// one in; so does a refused or failed quick fill. Saved with the form's Save, like contacts.

const LABEL: React.CSSProperties = { fontSize: 13, fontWeight: 600, color: '#2d3748' };
const INPUT: React.CSSProperties = { fontSize: 16, padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e0', width: '100%', boxSizing: 'border-box' };
const COLUMN: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 6 };
const ROW: React.CSSProperties = { display: 'flex', gap: 6, alignItems: 'center' };
const MUTED: React.CSSProperties = { fontSize: 13, color: '#718096' };
const ERROR: React.CSSProperties = { fontSize: 13, color: '#c53030' };
const AGES = Object.keys(AGE_LABELS) as AgeCategory[];
// Years before this one offered for adding, besides those that already have entries.
const RECENT_YEARS = 5;

// years / choices: null while loading; 'none' when quick fill can't be had.
type Adding = {
  year: number; years: number[] | null | 'none'; choices: EntryChoice[] | null | 'none';
  picked: EntryChoice | null; age: AgeCategory | ''; free: EntryDraft | null; error: string;
};

const choiceText = (c: EntryChoice, programs: PersonItem['options']) =>
  [programs.find(o => o.key === c.program)?.label ?? c.program, c.name, c.session !== null ? `Session ${c.session}` : null].filter(Boolean).join(' · ');

export function EntriesField({ item, entry, disabled, note, ownAge, thisYear, onChange }: {
  item: PersonItem; entry: ItemEntry | undefined; disabled: boolean; note: FieldNote | null;
  // The person's own age category, filled in when adding; null when not known.
  ownAge: AgeCategory | null; thisYear: number;
  onChange: (next: ItemEntry) => void;
}) {
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState<Adding | null>(null);
  const list = entry ? entry.entries ?? [] : sortEntries(item.entries ?? []);
  // A read-only item with nothing in it isn't shown at all.
  if (!entry && list.length === 0) return null;

  const id = `person-edit-item-${item.definitionId}`;
  const noteId = `${id}-note`;
  const programs = item.options;
  const setList = (next: YearEntry[]) => entry && onChange({ ...entry, entries: sortEntries(next) });

  // Asked in the tap's own handler (no effect): the years, then the chosen year's combinations. Each answer is kept
  // only while the adder is still on that year.
  const loadChoices = (year: number) => {
    void fetchEntryChoices(item.definitionId, year).then(choices =>
      setAdding(a => {
        if (!a || a.year !== year) return a;
        // No list to pick from (refused or failed): type it in.
        return choices ? { ...a, choices } : { ...a, choices: 'none', free: a.free ?? emptyDraft(year, ownAge) };
      }));
  };
  const startAdding = () => {
    setOpen(true);
    setAdding({ year: thisYear, years: null, choices: null, picked: null, age: ownAge ?? '', free: null, error: '' });
    void fetchEntryYears(item.definitionId).then(years => setAdding(a => (a ? { ...a, years: years ?? 'none' } : a)));
    loadChoices(thisYear);
  };
  const pickYear = (year: number) => {
    setAdding(a => (a ? { ...a, year, choices: null, picked: null, error: '' } : a));
    loadChoices(year);
  };
  const other = () => setAdding(a => (a ? { ...a, picked: null, error: '', free: emptyDraft(a.year, ownAge) } : a));
  const add = () => {
    if (!adding) return;
    if (adding.free) {
      const problem = validateDraft(adding.free, programs, list);
      if (problem) { setAdding({ ...adding, error: problem }); return; }
      setList([...list, draftEntry(adding.free)]);
    } else if (adding.picked) {
      const next = choiceEntry(adding.year, adding.picked, adding.age || null);
      if (list.some(x => sameEntry(x, next))) { setAdding({ ...adding, error: 'Already listed' }); return; }
      setList([...list, next]);
    }
    setAdding(null);
  };

  const years = adding
    ? yearChoices([...(Array.isArray(adding.years) ? adding.years : []), ...Array.from({ length: RECENT_YEARS }, (_, i) => thisYear - 1 - i)], thisYear)
    : [];
  const free = adding?.free;
  const setFree = (over: Partial<EntryDraft>) => setAdding(a => (a && a.free ? { ...a, free: { ...a.free, ...over }, error: '' } : a));
  const ageSelect = (value: AgeCategory | '', onPick: (v: AgeCategory | '') => void, label: string) => (
    <select aria-label={label} value={value} disabled={disabled} style={INPUT} onChange={ev => onPick(ev.target.value as AgeCategory | '')}>
      <option value="">{ownAge ? `Their own (${AGE_LABELS[ownAge]})` : 'Their own'}</option>
      {AGES.map(a => <option key={a} value={a}>{AGE_LABELS[a]}</option>)}
    </select>
  );

  return (
    <div style={COLUMN}>
      <button type="button" aria-expanded={open} aria-controls={`${id}-list`} aria-describedby={noteId} onClick={() => setOpen(o => !o)}
        style={{ ...LABEL, background: 'none', border: 'none', padding: '4px 0', cursor: 'pointer', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 6 }}>
        <span aria-hidden style={{ fontSize: 11 }}>{open ? '▼' : '▶'}</span>{item.name}
        <span style={{ fontWeight: 400, color: '#718096' }}>· {list.length}</span>
      </button>
      <Note id={noteId} note={note} />
      {open && (
        <div id={`${id}-list`} style={{ ...COLUMN, paddingLeft: 18 }}>
          {list.length === 0 && <div style={MUTED}>None yet.</div>}
          {list.map((e, i) => {
            const text = entryText(e, programs);
            return (
              <div key={`${text}-${i}`} style={ROW}>
                <span style={{ flexGrow: 1, fontSize: 15, color: '#2d3748' }}>{text}</span>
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

          {entry && adding && (
            <div role="group" aria-label={`Add to ${item.name}`} style={{ ...COLUMN, border: '1px solid #e2e8f0', borderRadius: 8, padding: 10 }}>
              {!free && (
                <>
                  <label htmlFor={`${id}-year`} style={LABEL}>Year</label>
                  <select id={`${id}-year`} value={adding.year} disabled={disabled} style={INPUT} onChange={ev => pickYear(Number(ev.target.value))}>
                    {years.map(y => <option key={y} value={y}>{y}</option>)}
                  </select>
                  {adding.choices === null && <div style={MUTED}>Loading…</div>}
                  {Array.isArray(adding.choices) && adding.choices.length > 0 && (
                    <div role="group" aria-label="Choices" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {adding.choices.map(c => {
                        const listed = list.some(x => sameEntry(x, { ...c, year: adding.year }));
                        const picked = adding.picked === c;
                        return (
                          <button key={`${c.program}-${c.name}-${c.session}`} type="button" disabled={disabled || listed} aria-pressed={picked}
                            onClick={() => setAdding({ ...adding, picked: c, error: '' })}
                            style={{ ...btn(picked ? '#3182ce' : 'white', picked ? 'white' : '#2b6cb0', '#bee3f8'), fontSize: 14, padding: '6px 10px', opacity: listed ? 0.5 : 1 }}>
                            {choiceText(c, programs)}
                            <span style={{ fontSize: 12, opacity: 0.8 }}>{' · '}{listed ? 'listed' : c.people === 0 ? 'new' : `${c.people} ${c.people === 1 ? 'person' : 'people'}`}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {Array.isArray(adding.choices) && adding.choices.length === 0 && <div style={MUTED}>Nothing listed for {adding.year} yet.</div>}
                  {adding.picked && (
                    <>
                      <div style={LABEL}>Age category</div>
                      {ageSelect(adding.age, v => setAdding({ ...adding, age: v }), 'Age category')}
                    </>
                  )}
                </>
              )}

              {free && (
                <>
                  <label htmlFor={`${id}-free-year`} style={LABEL}>Year</label>
                  <input id={`${id}-free-year`} inputMode="numeric" maxLength={4} value={free.year} disabled={disabled} autoComplete="off" style={INPUT}
                    onChange={ev => setFree({ year: ev.target.value })} />
                  <label htmlFor={`${id}-free-program`} style={LABEL}>Program</label>
                  <select id={`${id}-free-program`} value={free.program} disabled={disabled} style={INPUT} onChange={ev => setFree({ program: ev.target.value })}>
                    <option value="" />
                    {programs.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
                  </select>
                  <label htmlFor={`${id}-free-name`} style={LABEL}>Name</label>
                  <input id={`${id}-free-name`} value={free.name} disabled={disabled} autoComplete="off" style={INPUT} onChange={ev => setFree({ name: ev.target.value })} />
                  <label htmlFor={`${id}-free-session`} style={LABEL}>Session</label>
                  <input id={`${id}-free-session`} inputMode="numeric" maxLength={2} value={free.session} disabled={disabled} autoComplete="off" style={INPUT}
                    onChange={ev => setFree({ session: ev.target.value })} />
                  <div style={LABEL}>Age category</div>
                  {ageSelect(free.ageCategory, v => setFree({ ageCategory: v }), 'Age category')}
                </>
              )}

              {adding.error && <div role="alert" style={ERROR}>{adding.error}</div>}
              <div style={{ ...ROW, flexWrap: 'wrap' }}>
                <button type="button" disabled={disabled || (!free && !adding.picked)} onClick={add}
                  style={{ ...btn('#3182ce', 'white'), opacity: disabled || (!free && !adding.picked) ? 0.6 : 1 }}>Add</button>
                {!free && <button type="button" disabled={disabled} onClick={other} style={btn('white', '#3182ce', '#bee3f8')}>Other…</button>}
                <button type="button" disabled={disabled} onClick={() => setAdding(null)} style={btn('white', '#4a5568', '#cbd5e0')}>Cancel</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
