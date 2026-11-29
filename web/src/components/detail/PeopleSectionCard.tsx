import type { ComponentProps } from 'react';
import type { NucleusDetail, NucleusRow } from '@/types';
import type { PermissionSet } from '@/lib/access';
import PeopleCard from '../PeopleCard';
import type { SetOpen } from './shared';

// People (2026-11-18): everyone connected to this nucleus -- role holders here, plus
// residents on a home nucleus.
export default function PeopleSectionCard({ peopleOpen, setPeopleOpen, row, detail, permissions, peopleRefresh, participationRefresh, refreshRoleLists, handlePeopleChanged }: {
  peopleOpen: boolean;
  setPeopleOpen: SetOpen;
  row: NucleusRow;
  detail: NucleusDetail;
  permissions: PermissionSet;
  peopleRefresh: number;
  participationRefresh: number;
  refreshRoleLists: ComponentProps<typeof PeopleCard>['onRolesChanged'];
  handlePeopleChanged: ComponentProps<typeof PeopleCard>['onPeopleChanged'];
}) {
  return (
    <div className="card">
      <div
        className="card-header"
        onClick={() => setPeopleOpen(o => !o)}
        style={{ cursor: 'pointer', userSelect: 'none' }}
      >
        <span><span style={{ fontSize: 11, marginRight: 6 }}>{peopleOpen ? '▼' : '▶'}</span>People</span>
      </div>
      {peopleOpen && <div className="card-body">
        <PeopleCard nucleus={row.nucleus} isHome={detail.srp.isHome} permissions={permissions} refreshKey={peopleRefresh + participationRefresh} onRolesChanged={refreshRoleLists} onPeopleChanged={handlePeopleChanged} />
      </div>}
    </div>
  );
}
