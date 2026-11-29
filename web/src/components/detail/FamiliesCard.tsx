import type { NucleusRow } from '@/types';
import type { PermissionSet } from '@/lib/access';
import FamiliesList from '../FamiliesList';
import { Field } from './fields';
import type { CommitField, FormState, SetField, SetOpen } from './shared';

// Families (formerly "Population" -- now households only, 2026-10-08:
// Individuals Connected removed, Total Population and Makeup of Population
// moved to the Overview card)
export default function FamiliesCard({ familiesOpen, setFamiliesOpen, form, set, commitField, canWrite, permissions, row, familyCount, setFamilyCount, peopleRefresh, peopleChanged, setPeopleRefresh }: {
  familiesOpen: boolean;
  setFamiliesOpen: SetOpen;
  form: FormState;
  set: SetField;
  commitField: CommitField;
  canWrite: boolean;
  permissions: PermissionSet;
  row: NucleusRow;
  familyCount: number | undefined;
  setFamilyCount: (count: number | undefined) => void;
  peopleRefresh: number;
  peopleChanged: number;
  setPeopleRefresh: (update: (n: number) => number) => void;
}) {
  return (
    <div className="card">
      <div
        className="card-header"
        onClick={() => setFamiliesOpen(o => !o)}
        style={{ cursor: 'pointer', userSelect: 'none' }}
      >
        <span><span style={{ fontSize: 11, marginRight: 6 }}>{familiesOpen ? '▼' : '▶'}</span>Families</span>
      </div>
      {familiesOpen && <div className="card-body">
        <div className="field-grid-2">
          {/* Total Population moved to the Overview card, 2026-10-07 -- see its own comment there. */}
          <Field label="Total Households" value={form.totalHH}  onChange={v => set('totalHH', v)} onBlur={() => commitField('totalHH', 'Total Households', true)} readonly={!canWrite} integer />
          {/* Individuals Connected (indNum/connectedPopulation) removed 2026-10-08 --
              meaningless now that the Overview card's "In Conversation" field covers
              the same idea with real SRP sync. The underlying cluster-notebook field
              (connectedPopulation) is untouched -- just no longer shown/edited here. */}
          {/* Owner, 2026-11-27: the "%" box is gone; "(C)" is the Families list's count, one-person entries included. */}
          <Field
            label="Households Connected"
            info="Number of households where at least one person is engaged in a conversation about the Faith, participating, serving, and/or accompanying others."
            value={form.hhNum} onChange={v => set('hhNum', v)} onBlur={() => commitField('hhNum', 'Households Connected', true)} readonly={!canWrite} integer named={familyCount}
          />
        </div>
        <FamiliesList nucleus={row.nucleus} refreshKey={peopleRefresh + peopleChanged} canEdit={permissions.canWrite} onChanged={() => setPeopleRefresh(n => n + 1)} onCount={setFamilyCount} />
      </div>}
    </div>
  );
}
