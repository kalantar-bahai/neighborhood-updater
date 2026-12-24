import type { HouseholdMove } from '@/lib/households';
import { hiddenText } from '@kalantar-bahai/activity-ui';

// Shown above a Move button when the person lives in a household: in SRP the whole household moves together.
export function HouseholdMoveNote({ move, name }: { move: HouseholdMove; name: string }) {
  const hidden = hiddenText(move.hidden);
  return (
    <div style={{ border: '1px solid #fbd38d', background: '#fffaf0', borderRadius: 6, padding: 8, fontSize: 13, color: '#4a5568', display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ fontWeight: 600, color: '#744210' }}>Their whole household moves with them</div>
      <div>In SRP a household always moves together. These people move too:</div>
      <ul style={{ margin: 0, paddingLeft: 18 }}>
        {move.others.map((n, i) => <li key={`${i}-${n}`}>{n}</li>)}
        {hidden && <li>{hidden}</li>}
      </ul>
      <div style={{ fontSize: 12 }}>To move only {name}, remove them from the household first.</div>
    </div>
  );
}
