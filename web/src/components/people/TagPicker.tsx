import { useState } from 'react';
import type { ItemEntry, PersonItem } from '@/lib/personEdit';
import { foldText, matchingOption, newOptionProblem, suggestOptions } from '@/lib/tagPicker';
import { btn } from './shared';

// A multi-choice item shown as TAGS (#234, owner 2026-12-02: the list for ethnicity or language will never be complete).
// The chosen options are chips with ✕. Typing suggests options; picking one adds it. When nothing has that name,
// Add "<text>" adds it as a new option, created when the form is saved (cluster-notebook #211). The list of
// suggestions sits in the flow under the box, not in a popover, so the dialog's scrolling never clips it.

const LABEL: React.CSSProperties = { fontSize: 13, fontWeight: 600, color: '#2d3748' };
const INPUT: React.CSSProperties = { fontSize: 16, padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e0', width: '100%', boxSizing: 'border-box' };
const CHIP: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 15, padding: '4px 4px 4px 10px', borderRadius: 16, background: '#ebf8ff', color: '#2c5282', border: '1px solid #bee3f8' };
const ROW: React.CSSProperties = { padding: '10px 12px', fontSize: 15, cursor: 'pointer', borderBottom: '1px solid #edf2f7' };

type Row = { kind: 'option'; key: string; label: string } | { kind: 'add'; label: string };

export function TagPicker({ item, entry, disabled, inputId, describedBy, onChange }: {
  item: PersonItem; entry: ItemEntry; disabled: boolean; inputId: string; describedBy: string; onChange: (next: ItemEntry) => void;
}) {
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const [error, setError] = useState('');
  const added = entry.newOptions ?? [];
  const listId = `${inputId}-suggestions`;

  const typed = text.trim().replace(/\s+/g, ' ');
  const same = typed ? matchingOption(item.options, typed) : undefined;
  const alreadyAdded = added.some(l => foldText(l) === foldText(typed));
  const rows: Row[] = [
    ...suggestOptions(item.options, entry.values, typed).map(o => ({ kind: 'option' as const, key: o.key, label: o.label })),
    ...(typed && !same && !alreadyAdded ? [{ kind: 'add' as const, label: typed }] : []),
  ];
  const at = Math.min(active, rows.length - 1);

  const type = (v: string) => { setText(v); setActive(0); setError(''); };
  const pick = (row: Row) => {
    if (row.kind === 'option') onChange({ ...entry, values: [...entry.values, row.key] });
    else {
      const problem = newOptionProblem(row.label);
      if (problem) { setError(problem); return; }
      onChange({ ...entry, newOptions: [...added, row.label] });
    }
    type('');
  };
  const onKey = (ev: React.KeyboardEvent<HTMLInputElement>) => {
    if (ev.key === 'ArrowDown' && rows.length) { ev.preventDefault(); setActive((at + 1) % rows.length); }
    else if (ev.key === 'ArrowUp' && rows.length) { ev.preventDefault(); setActive((at - 1 + rows.length) % rows.length); }
    // Enter would otherwise submit nothing useful; it picks the highlighted row.
    else if (ev.key === 'Enter') { ev.preventDefault(); if (rows[at]) pick(rows[at]); }
    else if (ev.key === 'Escape' && text) { ev.preventDefault(); ev.stopPropagation(); type(''); }
  };

  const label = (key: string) => item.options.find(o => o.key === key)?.label ?? key;
  const chip = (text: string, isNew: boolean, remove: () => void) => (
    <span key={`${isNew ? 'new' : 'key'}-${text}`} style={CHIP}>
      {text}{isNew && <span style={{ fontSize: 12, color: '#718096' }}> (new)</span>}
      <button type="button" disabled={disabled} aria-label={`Remove ${text}`} onClick={remove}
        style={{ ...btn('transparent', '#2c5282'), border: 'none', padding: '2px 8px', minWidth: 32 }}>✕</button>
    </span>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <label htmlFor={inputId} style={LABEL}>{item.name}</label>
      {(entry.values.length > 0 || added.length > 0) && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {entry.values.map(k => chip(label(k), false, () => onChange({ ...entry, values: entry.values.filter(v => v !== k) })))}
          {added.map(l => chip(l, true, () => onChange({ ...entry, newOptions: added.filter(x => x !== l) })))}
        </div>
      )}
      <input id={inputId} role="combobox" aria-expanded={rows.length > 0} aria-controls={listId} aria-autocomplete="list"
        aria-activedescendant={rows.length ? `${listId}-${at}` : undefined} aria-describedby={describedBy}
        value={text} disabled={disabled} autoComplete="off" placeholder="Type to find or add" style={INPUT}
        onChange={ev => type(ev.target.value)} onKeyDown={onKey} />
      {rows.length > 0 && (
        <ul id={listId} role="listbox" aria-label={`${item.name} suggestions`}
          style={{ listStyle: 'none', margin: 0, padding: 0, border: '1px solid #cbd5e0', borderRadius: 6, overflow: 'hidden' }}>
          {rows.map((row, i) => (
            <li key={row.kind === 'option' ? row.key : 'add'} id={`${listId}-${i}`} role="option" aria-selected={i === at}
              onMouseDown={ev => ev.preventDefault()} onClick={() => pick(row)}
              style={{ ...ROW, background: i === at ? '#ebf8ff' : 'white', color: row.kind === 'add' ? '#2b6cb0' : '#2d3748' }}>
              {row.kind === 'option' ? row.label : `Add “${row.label}”`}
            </li>
          ))}
        </ul>
      )}
      {typed && same && entry.values.includes(same.key) && <div style={{ fontSize: 13, color: '#718096' }}>{same.label} is already chosen.</div>}
      {error && <div role="alert" style={{ fontSize: 13, color: '#c53030' }}>{error}</div>}
    </div>
  );
}
