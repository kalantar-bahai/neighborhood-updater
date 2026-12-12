import { KeepRoles } from './KeepRoles';
import { btn } from './shared';
import { localityValue } from '@/lib/addPerson';

const LABEL: React.CSSProperties = { fontSize: 13, fontWeight: 600, color: '#2d3748' };
const INPUT: React.CSSProperties = { fontSize: 16, padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e0', width: '100%', boxSizing: 'border-box' };

// Edit details' Neighborhood (Q191 part C), under Address: "Use <nucleus>" when what we hold suggests another one (only
// on a tap), the drop-down, and once a different one is chosen, who moves too and whether they keep their roles where
// they leave. Saved with the rest in one save (moveTo, all or nothing).
// here: the nucleus whose page this is, said as "here" in the roles question.
// required / error: Add person for a class, group or study circle, where SRP needs a place (Q195).
export function NeighborhoodField({ name, value, current, here = null, choices, suggestion, alsoMoves, oldRoles, keep, disabled, onChoose, onKeep, required = false, error, localities }: {
  name: string; value: string; current: string | null; here?: string | null; choices: string[]; suggestion: string | null;
  alsoMoves: string[]; oldRoles: string[]; keep: boolean; disabled: boolean;
  onChoose: (nucleus: string) => void; onKeep: (keep: boolean) => void; required?: boolean; error?: string;
  // A class, group or study circle (Q195): the cluster's localities too, under the neighborhoods.
  localities?: { id: string; name: string }[];
}) {
  const moving = value !== '' && value !== (current ?? '');
  const listed = current && !choices.includes(current) ? [current, ...choices] : choices;
  // The chosen one is always shown, even before (or without) the list: the starting neighborhood while the choices load.
  const options = value && !value.startsWith('locality:') && !listed.includes(value) ? [value, ...listed] : listed;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <label htmlFor="person-neighborhood" style={LABEL}>Neighborhood{required && ' *'}</label>
      {suggestion && suggestion !== value && options.includes(suggestion) && (
        <button type="button" disabled={disabled} onClick={() => onChoose(suggestion)} style={{ ...btn('white', '#2b6cb0', '#bee3f8'), alignSelf: 'flex-start' }}>Use {suggestion}</button>
      )}
      <select id="person-neighborhood" value={value} disabled={disabled} onChange={ev => onChoose(ev.target.value)} style={INPUT}>
        {!current && <option value="">Choose…</option>}
        {localities ? (
          <>
            <optgroup label="Neighborhoods">{options.map(n => <option key={n} value={n}>{n}</option>)}</optgroup>
            <optgroup label="Localities">{localities.map(l => <option key={l.id} value={localityValue(l.id)}>{l.name}</option>)}</optgroup>
          </>
        ) : options.map(n => <option key={n} value={n}>{n}</option>)}
      </select>
      {error && <div role="alert" style={{ fontSize: 13, color: '#c53030' }}>{error}</div>}
      {moving && alsoMoves.length > 0 && <div style={{ fontSize: 14 }}>Also moves: {alsoMoves.join(', ')}</div>}
      {moving && current && <KeepRoles name={name} roles={oldRoles} at={current === here ? null : current} keep={keep} disabled={disabled} onKeep={onKeep} />}
    </div>
  );
}
