import type { NucleusDetail } from '@/types';
import { includedNucleiTitle } from '@/lib/cards';
import type { ChildNode } from '@/lib/children';
import { NucleusGroupRows, type AddChild, type OpenState } from '../NucleusGroup';
import AddHere from '../AddHere';
import type { SetOpen } from './shared';
import CollapsibleCard from '../CollapsibleCard';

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
    <CollapsibleCard
      title={<>
        {includedNucleiTitle(childNodes.length)}
        {canAddChild && <AddHere where={detail.row.nucleus} onClick={() => addChild.open(detail.row.nucleus)} />}
      </>}
      open={childrenOpen}
      onToggle={() => setChildrenOpen(o => !o)}
      titleStyle={{ display: 'flex', alignItems: 'center' }}
      noBody={childNodes.length === 0}
    >
      <NucleusGroupRows nodes={childNodes} onSelect={onOpenNucleus} openState={{ open: cardOpen, onOpenChange: onCardOpenChange }} keyPrefix="children" addChild={addChild} />
    </CollapsibleCard>
  );
}
