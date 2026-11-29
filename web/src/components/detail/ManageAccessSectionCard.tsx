import type { NucleusRow } from '@/types';
import ManageAccessCard from '../ManageAccessCard';
import type { SetOpen } from './shared';

export default function ManageAccessSectionCard({ accessOpen, setAccessOpen, row }: {
  accessOpen: boolean;
  setAccessOpen: SetOpen;
  row: NucleusRow;
}) {
  return (
    <div className="card">
      <div
        className="card-header"
        onClick={() => setAccessOpen(o => !o)}
        style={{ cursor: 'pointer', userSelect: 'none' }}
      >
        <span><span style={{ fontSize: 11, marginRight: 6 }}>{accessOpen ? '▼' : '▶'}</span>Manage Access</span>
      </div>
      {accessOpen && (
        <div className="card-body">
          <ManageAccessCard nucleus={row.nucleus} />
        </div>
      )}
    </div>
  );
}
