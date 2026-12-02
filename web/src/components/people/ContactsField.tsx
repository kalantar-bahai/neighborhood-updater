import { CONTACT_NAME_MAX, CONTACT_VALUE_MAX, RELATIONSHIP_LABELS, emptyContact, type ContactRow, type Relationship } from '@/lib/personEdit';
import { btn } from './shared';

// "Contacts" in Edit details (stage 3): relationship, name, phone and email per contact, saved with the rest.
// Kept in this app only; shown only to those who may edit them.

const INPUT: React.CSSProperties = { fontSize: 16, padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e0', width: '100%', boxSizing: 'border-box' };
const ERROR: React.CSSProperties = { fontSize: 13, color: '#c53030' };
// Each row's relationship select, for focusing a row with an error.
export const contactInputId = (firstId: string, i: number) => (i === 0 ? firstId : `${firstId}-${i + 1}`);

export function ContactsField({ rows, rowErrors, firstId, disabled, onChange }: {
  rows: ContactRow[];
  // validateContacts' result, by row index.
  rowErrors: Record<number, string>;
  // The id of the first input, so a refusal can focus the list.
  firstId: string;
  disabled: boolean;
  onChange: (rows: ContactRow[]) => void;
}) {
  const update = (i: number, change: Partial<ContactRow>) => onChange(rows.map((c, j) => (j === i ? { ...c, ...change } : c)));
  return (
    <>
      {rows.map((c, i) => {
        const n = i + 1;
        const error = rowErrors[i];
        const errorId = `person-edit-contact-${n}-note`;
        const a11y = { 'aria-describedby': errorId, 'aria-invalid': Boolean(error) };
        return (
          <div key={c.key} style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 8, border: '1px solid #e2e8f0', borderRadius: 6 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <select id={contactInputId(firstId, i)} {...a11y} aria-label={`Contact ${n} relationship`} value={c.relationship} disabled={disabled}
                onChange={ev => update(i, { relationship: ev.target.value as Relationship | '' })} style={{ ...INPUT, flex: 1, minWidth: 0 }}>
                <option value="" />
                {(Object.keys(RELATIONSHIP_LABELS) as Relationship[]).map(r => <option key={r} value={r}>{RELATIONSHIP_LABELS[r]}</option>)}
              </select>
              <button type="button" disabled={disabled} aria-label={`Remove contact ${n}`} onClick={() => onChange(rows.filter((_, j) => j !== i))}
                style={{ ...btn('white', '#4a5568', '#cbd5e0'), minWidth: 40 }}>✕</button>
            </div>
            <input {...a11y} aria-label={`Contact ${n} name`} placeholder="Name" value={c.name} maxLength={CONTACT_NAME_MAX} disabled={disabled} autoComplete="off"
              style={INPUT} onChange={ev => update(i, { name: ev.target.value })} />
            <input {...a11y} type="tel" aria-label={`Contact ${n} phone`} placeholder="Phone" value={c.phone} maxLength={CONTACT_VALUE_MAX} disabled={disabled} autoComplete="off"
              style={INPUT} onChange={ev => update(i, { phone: ev.target.value })} />
            <input {...a11y} type="email" aria-label={`Contact ${n} email`} placeholder="Email" value={c.email} maxLength={CONTACT_VALUE_MAX} disabled={disabled} autoComplete="off"
              style={INPUT} onChange={ev => update(i, { email: ev.target.value })} />
            {error ? <div id={errorId} style={ERROR}>{error}</div> : <div id={errorId} hidden />}
          </div>
        );
      })}
      <button type="button" id={rows.length === 0 ? firstId : undefined} disabled={disabled} onClick={() => onChange([...rows, emptyContact()])}
        style={{ ...btn('white', '#3182ce', '#bee3f8'), alignSelf: 'flex-start' }}>+ Add contact</button>
    </>
  );
}
