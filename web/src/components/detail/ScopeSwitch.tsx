import { scopeSwitchLabel, type Scope } from '@/lib/parentScope';

// The parent page's one switch (#189): this nucleus with its child neighbourhoods, or this one only. Nothing when
// there are no child neighbourhoods.
export default function ScopeSwitch({ count, scope, onChange }: { count: number; scope: Scope; onChange: (s: Scope) => void }) {
  const including = scopeSwitchLabel(count);
  if (!including) return null;
  const options: [Scope, string][] = [['including', including], ['only', 'This neighbourhood only']];
  return (
    <div role="group" aria-label="Show" style={{ display: 'flex', margin: '0 0 12px' }}>
      {options.map(([value, text], i) => {
        const on = scope === value;
        return (
          <button key={value} type="button" aria-pressed={on} onClick={() => onChange(value)}
            style={{
              flex: 1, fontSize: 14, padding: '8px 10px', minHeight: 44, cursor: 'pointer', fontWeight: on ? 600 : 400,
              color: on ? 'white' : '#2c5282', background: on ? '#2c5282' : 'white', border: '1px solid #2c5282',
              borderRadius: i === 0 ? '8px 0 0 8px' : '0 8px 8px 0',
            }}>
            {text}
          </button>
        );
      })}
    </div>
  );
}
