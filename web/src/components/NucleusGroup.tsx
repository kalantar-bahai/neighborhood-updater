'use client';

import { NucleusSummary } from '@/types';
import type { ChildNode } from '@/lib/children';
import NucleusListRow, { NameSrpDot, NucleusBadges } from './NucleusListRow';
import AddHere from './AddHere';

// Nuclei under a parent, as the home page shows them: a row each, or, for one with children of its own, a parent bar
// again, so any depth nests the same way. Every child sits at the same indent in the same style; only ▶ marks one with
// children (#239). Used on the home page and in the nucleus page's
// Child nuclei card (owner, 2026-11-27).
export function NucleusGroupRows({ nodes, onSelect, openState, keyPrefix, addChild }: {
  nodes: ChildNode[];
  onSelect: (name: string) => void;
  openState: OpenState;
  keyPrefix: string;
  addChild?: AddChild;
}) {
  return nodes.map(n => n.children.length
    ? <NucleusGroup key={n.row.nucleus} label={n.row.nucleus} row={n.row} nodes={n.children} onSelect={onSelect}
        openState={openState} keyPrefix={keyPrefix} addChild={addChild} nested />
    : <div key={n.row.nucleus} className="nested-group"><NucleusListRow r={n.row} onSelect={onSelect} addChild={addChild} /></div>);
}

// Which bars are open, kept by the page (AppClient, per page) so that leaving and coming back finds them as they
// were (owner, 2026-11-27). Keys are `${keyPrefix}/${label}`, nested bars extending their parent's key.
export type OpenState = { open: Record<string, boolean>; onOpenChange: (key: string, open: boolean) => void };

// "+ Add" on a parent bar: `can` says whether this user may add under that parent (its cluster), `open` starts the
// form with the parent filled in (owner, 2026-11-27).
export type AddChild = { can: (parent: string) => boolean; open: (parent: string) => void };

// A parent bar (▶ and a label, closed at first) that opens to the nuclei under it. The label is the parent nucleus
// (`row`, tap to open it), or just its name when the parent isn't in the user's list.
export default function NucleusGroup({ label, row, nodes, onSelect, openState, keyPrefix, addChild, nested = false }: {
  label: string;
  row?: NucleusSummary;
  nodes: ChildNode[];
  onSelect: (name: string) => void;
  openState: OpenState;
  keyPrefix: string;
  addChild?: AddChild;
  nested?: boolean;
}) {
  const key = `${keyPrefix}/${label}`;
  const isOpen = openState.open[key] ?? false;
  const toggle = () => openState.onOpenChange(key, !isOpen);
  return (
    <div className={nested ? 'nested-group' : undefined}>
      <div className="parent-item">
        <span
          role="button"
          tabIndex={0}
          aria-expanded={isOpen}
          aria-label={`${isOpen ? 'Hide' : 'Show'} the nuclei under ${label}`}
          className={`parent-arrow${isOpen ? ' open' : ''}`}
          onClick={toggle}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } }}
        >▶</span>
        <span className="parent-name" onClick={row ? () => onSelect(row.nucleus) : toggle}>
          {label}
          {row && <NameSrpDot r={row} />}
          {row && addChild?.can(row.nucleus) && <AddHere where={row.nucleus} onClick={() => addChild.open(row.nucleus)} />}
        </span>
        {row && <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><NucleusBadges r={row} /></span>}
      </div>
      {isOpen && <div className="pocket-rows open"><NucleusGroupRows nodes={nodes} onSelect={onSelect} openState={openState} keyPrefix={key} addChild={addChild} /></div>}
    </div>
  );
}
