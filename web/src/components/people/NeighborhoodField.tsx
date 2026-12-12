import { KeepRoles } from './KeepRoles';
import { btn } from './shared';

const LABEL: React.CSSProperties = { fontSize: 13, fontWeight: 600, color: '#2d3748' };
const INPUT: React.CSSProperties = { fontSize: 16, padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e0', width: '100%', boxSizing: 'border-box' };

// Edit details' Neighborhood (Q191 part C), under Address: "Use <nucleus>" when what we hold suggests another one (only
// on a tap), the drop-down, and once a different one is chosen, who moves too and whether they keep their roles where
// they leave. Saved with the rest in one save (moveTo, all or nothing).
// here: the nucleus whose page this is, said as "here" in the roles question.
export function NeighborhoodField({ name, value, current, here = null, choices, suggestion, alsoMoves, oldRoles, keep, disabled, onChoose, onKeep }: {
  name: string; value: string; current: string | null; here?: string | null; choices: string[]; suggestion: string | null;
  alsoMoves: string[]; oldRoles: string[]; keep: boolean; disabled: boolean;
  onChoose: (nucleus: string) => void; onKeep: (keep: boolean) => void;
}) {
  const moving = value !== '' && value !== (current ?? '');
  const options = current && !choices.includes(current) ? [current, ...choices] : choices;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <label htmlFor="person-neighborhood" style={LABEL}>Neighborhood</label>
      {suggestion && suggestion !== value && options.includes(suggestion) && (
        <button type="button" disabled={disabled} onClick={() => onChoose(suggestion)} style={{ ...btn('white', '#2b6cb0', '#bee3f8'), alignSelf: 'flex-start' }}>Use {suggestion}</button>
      )}
      <select id="person-neighborhood" value={value} disabled={disabled} onChange={ev => onChoose(ev.target.value)} style={INPUT}>
        {!current && <option value="">Choose…</option>}
        {options.map(n => <option key={n} value={n}>{n}</option>)}
      </select>
      {moving && alsoMoves.length > 0 && <div style={{ fontSize: 14 }}>Also moves: {alsoMoves.join(', ')}</div>}
      {moving && current && <KeepRoles name={name} roles={oldRoles} at={current === here ? null : current} keep={keep} disabled={disabled} onKeep={onKeep} />}
    </div>
  );
}
