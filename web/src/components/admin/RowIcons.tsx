// The Admin lists' one-line rows (Roles, People not in SRP; owner 2026-12-14): an optional twisty, the name (a tap
// opens the person in place), small grey words after it, and icons at the right that are always in the same place,
// disabled with the reason as their tooltip. A long name shortens; the icons never move.

export const ICON_BTN: React.CSSProperties = {
  width: 40, height: 40, flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  background: 'none', border: 'none', borderRadius: 6, padding: 0, cursor: 'pointer', color: '#2b6cb0',
};
export const ICON_SVG = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };

// One icon. label: what a screen reader says (with the person's name); tip: the tooltip, the reason when it is off.
export function IconButton({ icon, label, tip, enabled, danger = false, onClick }: {
  icon: React.ReactNode; label: string; tip: string; enabled: boolean; danger?: boolean; onClick: () => void;
}) {
  return (
    <button type="button" disabled={!enabled} onClick={onClick} aria-label={label} title={tip}
      style={{ ...ICON_BTN, color: danger ? '#c53030' : ICON_BTN.color, opacity: enabled ? 1 : 0.25, cursor: enabled ? 'pointer' : 'default' }}>
      {icon}
    </button>
  );
}

export function PersonIconRow({ lead, name, after, icons, onOpen }: {
  lead?: React.ReactNode; name: React.ReactNode; after?: React.ReactNode; icons: React.ReactNode; onOpen: () => void;
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
      {lead}
      <button type="button" onClick={onOpen}
        style={{ flex: 1, minWidth: 0, textAlign: 'left', background: 'none', border: 'none', padding: '0 4px', minHeight: 40, cursor: 'pointer', fontSize: 14, color: 'inherit', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {name}
        {after && <span style={{ fontSize: 12, color: '#718096', marginLeft: 6 }}>{after}</span>}
      </button>
      <span style={{ display: 'inline-flex', flexShrink: 0 }}>{icons}</span>
    </div>
  );
}
