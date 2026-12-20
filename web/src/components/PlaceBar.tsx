import type { ReactNode } from 'react';

// Home's bar for a cluster or a locality (#495). The name opens its page where the user may; the arrow, and the rest
// of the bar, open and close the list under it. Without a page, the name does that too.
export default function PlaceBar({ name, count, open, onToggle, onOpenPage, add, indent = false }: {
  name: string;
  count: string;
  open: boolean;
  // Null when there is nothing to choose between: the list is always open.
  onToggle: (() => void) | null;
  onOpenPage: (() => void) | null;
  add?: ReactNode;
  indent?: boolean;
}) {
  return (
    <div className="cluster-header" onClick={onToggle ?? undefined}
      style={{ minHeight: 44, paddingTop: 0, paddingBottom: 0, paddingLeft: (indent ? 20 : 14) - (onToggle ? 14 : 0), ...(onToggle ? {} : { cursor: 'default' }) }}>
      <div style={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
        {onToggle && (
          <button type="button" aria-expanded={open} aria-label={`${open ? 'Hide' : 'Show'} the nuclei in ${name}`}
            onClick={e => { e.stopPropagation(); onToggle(); }}
            style={{ width: 44, height: 44, flexShrink: 0, background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}>
            <span className={`cluster-arrow${open ? ' open' : ''}`} aria-hidden>▶</span>
          </button>
        )}
        {onOpenPage
          ? <button type="button" className="cluster-name place-link" onClick={e => { e.stopPropagation(); onOpenPage(); }}>{name}</button>
          : <span className="cluster-name">{name}</span>}
        {add}
      </div>
      <span className="cluster-count" style={{ flexShrink: 0, marginLeft: 8 }}>{count}</span>
    </div>
  );
}
