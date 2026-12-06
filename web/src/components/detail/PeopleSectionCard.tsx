import type { ComponentProps } from 'react';
import type { NucleusDetail, NucleusRow } from '@/types';
import type { PermissionSet } from '@/lib/access';
import PeopleCard from '../PeopleCard';
import type { SetOpen } from './shared';
import CollapsibleCard from '../CollapsibleCard';

// People (2026-11-18): everyone connected to this nucleus -- role holders here, plus
// residents on a home nucleus.
export default function PeopleSectionCard({ peopleOpen, setPeopleOpen, row, detail, permissions, includeChildren, allPermissions, onOpenNucleus, onShowOwn, peopleRefresh, participationRefresh, refreshRoleLists, handlePeopleChanged, canCheckSrp }: {
  peopleOpen: boolean;
  setPeopleOpen: SetOpen;
  row: NucleusRow;
  detail: NucleusDetail;
  permissions: PermissionSet;
  includeChildren: boolean;
  allPermissions: Record<string, PermissionSet>;
  onOpenNucleus: (name: string) => void;
  onShowOwn: () => void;
  peopleRefresh: number;
  participationRefresh: number;
  refreshRoleLists: ComponentProps<typeof PeopleCard>['onRolesChanged'];
  handlePeopleChanged: ComponentProps<typeof PeopleCard>['onPeopleChanged'];
  canCheckSrp: boolean;
}) {
  return (
    <CollapsibleCard
      title="People"
      open={peopleOpen}
      onToggle={() => setPeopleOpen(o => !o)}
    >
      <PeopleCard nucleus={row.nucleus} includeChildren={includeChildren} allPermissions={allPermissions} onOpenNucleus={onOpenNucleus} onShowOwn={onShowOwn} isHome={detail.srp.isHome} permissions={permissions} refreshKey={peopleRefresh + participationRefresh} onRolesChanged={refreshRoleLists} onPeopleChanged={handlePeopleChanged} canCheckSrp={canCheckSrp} />
    </CollapsibleCard>
  );
}
