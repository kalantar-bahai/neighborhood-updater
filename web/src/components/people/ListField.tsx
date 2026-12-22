import { btn } from './shared';

// The id of a list row's input in Edit details: the first row keeps the field's own id (focused for the field's errors).
export const rowInputId = (key: string, i: number) => (i === 0 ? `person-edit-${key}` : `person-edit-${key}-${i}`);

// Edit details' phones or emails: a row per value, each with its remove button, then "+ Add".
// `bad` is a row the save refused (#547: a phone SRP would reject); its words show under that row.
export function ListField({ name, type, label, values, disabled, addLabel, removeLabel, inputStyle, bad, onChange }: {
  name: 'phones' | 'emails'; type: 'tel' | 'email'; label: string; values: string[]; disabled: boolean;
  addLabel: string; removeLabel: string; inputStyle: React.CSSProperties;
  bad?: { row: number; error: string } | null;
  onChange: (values: string[]) => void;
}) {
  return (
    <>
      {values.map((v, i) => {
        const wrong = bad?.row === i;
        const noteId = `person-edit-${name}-${i}-note`;
        return (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <input id={rowInputId(name, i)} type={type} value={v} disabled={disabled} autoComplete="off"
                aria-label={`${label} ${i + 1}`} style={inputStyle}
                {...(wrong ? { 'aria-invalid': true, 'aria-describedby': noteId } : {})}
                onChange={ev => onChange(values.map((x, j) => (j === i ? ev.target.value : x)))} />
              <button type="button" disabled={disabled} aria-label={`${removeLabel} ${i + 1}`} onClick={() => onChange(values.filter((_, j) => j !== i))}
                style={{ ...btn('white', '#4a5568', '#cbd5e0'), minWidth: 40 }}>✕</button>
            </div>
            {wrong && <div id={noteId} style={{ fontSize: 13, color: '#c53030' }}>{bad.error}</div>}
          </div>
        );
      })}
      <button type="button" disabled={disabled} onClick={() => onChange([...values, ''])}
        style={{ ...btn('white', '#3182ce', '#bee3f8'), alignSelf: 'flex-start' }}>{addLabel}</button>
    </>
  );
}
