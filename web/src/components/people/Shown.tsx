// Inspect (Q191): one field as its label and its value in real text that wraps and can be selected. Used by every
// field of Edit details when it is read-only, so nothing a field holds is hidden; an empty field isn't shown at all.
export const SHOWN_LABEL: React.CSSProperties = { fontSize: 13, fontWeight: 600, color: '#2d3748' };
const VALUE: React.CSSProperties = { fontSize: 15, color: '#2d3748', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', userSelect: 'text' };

const empty = (v: React.ReactNode) => v === null || v === undefined || v === false || v === '' || (Array.isArray(v) && v.length === 0);

export function Shown({ label, children }: { label: string; children: React.ReactNode }) {
  if (empty(children)) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={SHOWN_LABEL}>{label}</div>
      <div style={VALUE}>{children}</div>
    </div>
  );
}

// Phones and emails as links, one per line, as in the person view.
export const telHref = (p: string) => `tel:${p.replace(/[^\d+]/g, '')}`;
export function Links({ values, kind }: { values: string[]; kind: 'tel' | 'mailto' }) {
  const shown = values.map(v => v.trim()).filter(Boolean);
  if (!shown.length) return null;
  return (
    <>{shown.map(v => (
      <span key={v} style={{ display: 'block' }}>
        <a href={kind === 'tel' ? telHref(v) : `mailto:${v}`} style={{ color: '#2b6cb0' }}>{v}</a>
      </span>
    ))}</>
  );
}
