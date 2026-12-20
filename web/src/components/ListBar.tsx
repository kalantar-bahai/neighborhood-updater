import type { ReactNode } from 'react';

// A bar over a list: a cluster or locality on Home (#495), or a parent nucleus there and on the pages' lists of nuclei.
// The arrow opens and closes the list; the rest of the bar opens the page (#518). Without a page to open, the whole
// bar opens and closes the list.
export default function ListBar({ name, nuclei, look, open, onToggle, onOpenPage, after, right, indent = false }: {
  name: string;
  // Where the nuclei are, for screen readers: "in Sampleton", "under Maple Court".
  nuclei: string;
  look: 'place' | 'nucleus';
  open: boolean;
  // Null when there is nothing to choose between: the list is always open.
  onToggle: (() => void) | null;
  onOpenPage: (() => void) | null;
  // Right after the name, and at the bar's end.
  after?: ReactNode;
  right?: ReactNode;
  indent?: boolean;
}) {
  const tap = onOpenPage ?? onToggle;
  const nameClass = look === 'place' ? 'cluster-name' : 'parent-name';
  return (
    <div className={look === 'place' ? 'cluster-header' : 'parent-item'} onClick={tap ?? undefined}
      style={{ minHeight: 44, paddingTop: 0, paddingBottom: 0, paddingLeft: (indent ? 20 : 14) - (onToggle ? 14 : 0), cursor: tap ? 'pointer' : 'default' }}>
      <div style={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
        {onToggle && (
          <button type="button" aria-expanded={open} aria-label={`${open ? 'Hide' : 'Show'} the nuclei ${nuclei}`}
            onClick={e => { e.stopPropagation(); onToggle(); }}
            style={{ width: 44, height: 44, flexShrink: 0, background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}>
            <span className={`cluster-arrow${open ? ' open' : ''}`} aria-hidden>▶</span>
          </button>
        )}
        {/* A button, for the keyboard; its tap is the bar's. */}
        {onOpenPage
          ? <button type="button" className={`${nameClass} bar-link`}>{name}</button>
          : <span className={nameClass}>{name}</span>}
        {after}
      </div>
      <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0, marginLeft: 8 }}>{right}</span>
    </div>
  );
}
