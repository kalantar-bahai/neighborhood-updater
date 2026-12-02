import { ITEM_VALUE_MAX, type FieldNote, type ItemEntry, type PersonItem } from '@/lib/personEdit';
import { Note } from './FieldNote';
import { TagPicker } from './TagPicker';

// One comment item in "Edit details" (stage 2a). An item the viewer may edit takes its form entry; one they may only
// see shows its value as text, and is left out when it has none.

const LABEL: React.CSSProperties = { fontSize: 13, fontWeight: 600, color: '#2d3748' };
const INPUT: React.CSSProperties = { fontSize: 16, padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e0', width: '100%', boxSizing: 'border-box' };
const CHOICE: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 6, fontSize: 15, padding: '8px 12px', border: '1px solid #cbd5e0', borderRadius: 6, cursor: 'pointer' };
const FIELDSET: React.CSSProperties = { border: 0, padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 6 };
const COLUMN: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 6 };

const inputId = (item: PersonItem) => `person-edit-item-${item.definitionId}`;

// What an item holds, in words, for one the viewer can't edit. Null when it holds nothing.
export function itemText(item: PersonItem): string | null {
  const label = (key: string) => item.options.find(o => o.key === key)?.label ?? key;
  switch (item.kind) {
    case 'MARKER': return item.value === 'true' ? 'Yes' : null;
    case 'VALUE': return item.value?.trim() || null;
    case 'CHOICE': return item.value ? label(item.value) : null;
    case 'PROGRAMS': return item.values?.length ? item.values.map(label).join(', ') : null;
    // Shown by EntriesField, not here.
    case 'ENTRIES': return item.entries?.length ? `${item.entries.length}` : null;
  }
}

// An item with its sending state underneath (stage 2b: items mapped to SRP), as basic fields have.
export function ItemField({ note, ...props }: {
  item: PersonItem; entry: ItemEntry | undefined; disabled: boolean; note: FieldNote | null; onChange: (next: ItemEntry) => void;
}) {
  // A read-only item with nothing in it isn't shown at all.
  if (!props.entry && itemText(props.item) === null) return null;
  return (
    <div style={COLUMN}>
      <ItemInput {...props} describedBy={noteId(props.item)} />
      <Note id={noteId(props.item)} note={note} />
    </div>
  );
}

const noteId = (item: PersonItem) => `person-edit-item-${item.definitionId}-note`;

function ItemInput({ item, entry, disabled, describedBy, onChange }: {
  item: PersonItem; entry: ItemEntry | undefined; disabled: boolean; describedBy: string; onChange: (next: ItemEntry) => void;
}) {
  if (!entry) {
    const text = itemText(item);
    if (text === null) return null;
    return (
      <div style={COLUMN}>
        <div style={LABEL}>{item.name}</div>
        <div style={{ fontSize: 15, color: '#2d3748' }}>{text}</div>
      </div>
    );
  }
  switch (item.kind) {
    case 'MARKER':
      return (
        <label style={{ ...CHOICE, alignSelf: 'flex-start' }}>
          <input id={inputId(item)} aria-describedby={describedBy} type="checkbox" checked={entry.value === 'true'} disabled={disabled}
            onChange={ev => onChange({ ...entry, value: ev.target.checked ? 'true' : '' })} />
          {item.name}
        </label>
      );
    case 'VALUE':
      return (
        <div style={COLUMN}>
          <label htmlFor={inputId(item)} style={LABEL}>{item.name}</label>
          <input id={inputId(item)} aria-describedby={describedBy} value={entry.value} maxLength={ITEM_VALUE_MAX} disabled={disabled} autoComplete="off" style={INPUT}
            onChange={ev => onChange({ ...entry, value: ev.target.value })} />
        </div>
      );
    case 'CHOICE':
      return (
        <div style={COLUMN}>
          <label htmlFor={inputId(item)} style={LABEL}>{item.name}</label>
          <select id={inputId(item)} aria-describedby={describedBy} value={entry.value} disabled={disabled} style={INPUT} onChange={ev => onChange({ ...entry, value: ev.target.value })}>
            <option value="" />
            {/* A value whose option was removed still shows, so saving something else doesn't clear it unseen. */}
            {entry.value && !item.options.some(o => o.key === entry.value) && <option value={entry.value}>{entry.value}</option>}
            {item.options.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
          </select>
        </div>
      );
    case 'PROGRAMS':
      if (item.display === 'TAGS') return <TagPicker item={item} entry={entry} disabled={disabled} inputId={inputId(item)} describedBy={describedBy} onChange={onChange} />;
      return (
        <fieldset style={FIELDSET}>
          <legend style={{ ...LABEL, padding: 0, marginBottom: 6 }}>{item.name}</legend>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {item.options.map((o, i) => (
              <label key={o.key} style={CHOICE}>
                <input id={i === 0 ? inputId(item) : undefined} aria-describedby={describedBy} type="checkbox" checked={entry.values.includes(o.key)} disabled={disabled}
                  onChange={ev => onChange({ ...entry, values: ev.target.checked ? [...entry.values, o.key] : entry.values.filter(v => v !== o.key) })} />
                {o.label}
              </label>
            ))}
          </div>
        </fieldset>
      );
    case 'ENTRIES':
      return null;
  }
}
