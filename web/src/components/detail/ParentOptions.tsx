import { matchParentChoices } from '@/lib/nucleusIdentity';

// The Parent Nucleus options under its search box (owner, 2026-11-28). pointerdown and mousedown are cancelled
// so the box keeps focus until the tap lands where the browser allows it; the box's blur delay covers the rest.
export default function ParentOptions({ choices, query, current, onPick }: { choices: string[]; query: string; current: string; onPick: (name: string) => void }) {
  const { shown, more } = matchParentChoices(choices, query);
  const option = (key: string, text: string, pick: string, muted = false) => (
    <button key={key} type="button" role="option" aria-selected={current === pick}
      onPointerDown={e => e.preventDefault()} onMouseDown={e => e.preventDefault()} onClick={() => onPick(pick)}
      style={{ textAlign: 'left', background: current === pick ? '#ebf8ff' : 'none', border: 'none', borderBottom: '1px solid #f7fafc', minHeight: 44, padding: '4px 8px', cursor: 'pointer', fontSize: 14, color: muted ? '#718096' : '#2d3748' }}>
      {text}
    </button>
  );
  return (
    <div id="parent-nucleus-options" role="listbox" aria-label="Parent nucleus options"
      style={{ marginTop: 4, border: '1px solid #e2e8f0', borderRadius: 6, maxHeight: 264, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
      {!query.trim() && current && option('none', 'No parent', '', true)}
      {shown.map(n => option(n, n, n))}
      {shown.length === 0 && <div style={{ fontSize: 13, color: '#718096', padding: 8 }}>No nucleus matches.</div>}
      {more && <div style={{ fontSize: 12, color: '#718096', padding: '4px 8px' }}>Keep typing to narrow the list.</div>}
    </div>
  );
}
