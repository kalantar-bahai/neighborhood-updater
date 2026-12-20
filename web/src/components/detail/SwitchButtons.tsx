// One choice out of a few, side by side: the parent page's switch (#189) and the place page's two (#494).
export default function SwitchButtons<T extends string>({ label, options, value, onChange }: {
  label: string; options: [T, string][]; value: T; onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} style={{ display: 'flex', margin: '0 0 12px' }}>
      {options.map(([option, text], i) => {
        const on = value === option;
        const left = i === 0 ? 8 : 0, right = i === options.length - 1 ? 8 : 0;
        return (
          <button key={option} type="button" aria-pressed={on} onClick={() => onChange(option)}
            style={{
              flex: 1, fontSize: 14, padding: '8px 10px', minHeight: 44, cursor: 'pointer', fontWeight: on ? 600 : 400,
              color: on ? 'white' : '#2c5282', background: on ? '#2c5282' : 'white', border: '1px solid #2c5282',
              borderLeftWidth: i === 0 ? 1 : 0, borderRadius: `${left}px ${right}px ${right}px ${left}px`,
            }}>
            {text}
          </button>
        );
      })}
    </div>
  );
}
