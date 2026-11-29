import type { NucleusDetail } from '@/types';
import type { ChildNode } from '@/lib/children';
import { NucleusGroupRows, type AddChild, type OpenState } from '../NucleusGroup';
import AddHere from '../AddHere';
import type { SetOpen } from './shared';

export default function ChildNucleiCard({ childrenOpen, setChildrenOpen, childNodes, canAddChild, detail, addChild, onOpenNucleus, cardOpen, onCardOpenChange }: {
  childrenOpen: boolean;
  setChildrenOpen: SetOpen;
  childNodes: ChildNode[];
  canAddChild: boolean;
  detail: NucleusDetail;
  addChild: AddChild;
  onOpenNucleus: (name: string) => void;
  cardOpen: OpenState['open'];
  onCardOpenChange: OpenState['onOpenChange'];
}) {
  return (
    <div className="card">
      <div className="card-header" onClick={() => setChildrenOpen(o => !o)} style={{ cursor: 'pointer', userSelect: 'none' }}>
        <span style={{ display: 'flex', alignItems: 'center' }}>
          <span style={{ fontSize: 11, marginRight: 6 }}>{childrenOpen ? '▼' : '▶'}</span>Child nuclei · {childNodes.length}
          {canAddChild && <AddHere where={detail.row.nucleus} onClick={() => addChild.open(detail.row.nucleus)} />}
        </span>
      </div>
      {childrenOpen && childNodes.length > 0 && (
        <div className="card-body">
          <NucleusGroupRows nodes={childNodes} onSelect={onOpenNucleus} openState={{ open: cardOpen, onOpenChange: onCardOpenChange }} keyPrefix="children" addChild={addChild} />
        </div>
      )}
    </div>
  );
}
