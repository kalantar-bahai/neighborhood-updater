import type { NucleusRow } from '@/types';
import ManageAccessCard from '../ManageAccessCard';
import type { SetOpen } from './shared';
import CollapsibleCard from '../CollapsibleCard';

export default function ManageAccessSectionCard({ accessOpen, setAccessOpen, row }: {
  accessOpen: boolean;
  setAccessOpen: SetOpen;
  row: NucleusRow;
}) {
  return (
    <CollapsibleCard
      title="Manage Access"
      open={accessOpen}
      onToggle={() => setAccessOpen(o => !o)}
    >
      <ManageAccessCard nucleus={row.nucleus} cluster={row.cluster} />
    </CollapsibleCard>
  );
}
