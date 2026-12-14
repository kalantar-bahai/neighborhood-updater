import type { ComponentProps } from 'react';
import type { NucleusDetail, NucleusRow } from '@/types';
import type { PermissionSet } from '@/lib/access';
import PeopleCard from '../PeopleCard';
import type { SetOpen } from './shared';
import CollapsibleCard from '../CollapsibleCard';

// People (2026-11-18): everyone connected to this nucleus -- role holders here, plus
// residents on a home nucleus.
export default function PeopleSectionCard({ peopleOpen, setPeopleOpen, row, detail, permissions, includeChildren, onOpenNucleus, onShowOwn, peopleRefresh, participationRefresh, refreshRoleLists, handlePeopleChanged, chosenFilter, onChooseFilter }: {
  peopleOpen: boolean;
  setPeopleOpen: SetOpen;
  row: NucleusRow;
  detail: NucleusDetail;
  permissions: PermissionSet;
  includeChildren: boolean;
  onOpenNucleus: (name: string) => void;
  onShowOwn: () => void;
  peopleRefresh: number;
  participationRefresh: number;
  refreshRoleLists: ComponentProps<typeof PeopleCard>['onRolesChanged'];
  handlePeopleChanged: ComponentProps<typeof PeopleCard>['onPeopleChanged'];
  chosenFilter: ComponentProps<typeof PeopleCard>['chosenFilter'];
  onChooseFilter: ComponentProps<typeof PeopleCard>['onChooseFilter'];
}) {
  return (
    <CollapsibleCard
      title="People"
      open={peopleOpen}
      onToggle={() => setPeopleOpen(o => !o)}
    >
      <PeopleCard nucleus={row.nucleus} includeChildren={includeChildren} onOpenNucleus={onOpenNucleus} onShowOwn={onShowOwn} isHome={detail.srp.isHome} permissions={permissions} refreshKey={peopleRefresh + participationRefresh} onRolesChanged={refreshRoleLists} onPeopleChanged={handlePeopleChanged}
        chosenFilter={chosenFilter} onChooseFilter={onChooseFilter} />
    </CollapsibleCard>
  );
}
