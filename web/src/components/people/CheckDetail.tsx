import type { PersonCheck } from '@kalantar-bahai/activity-ui';
import { checkErrorDetail } from '@/lib/checkDetail';

// Under "Couldn't check.": cluster-notebook's errorDetail, one small grey line, for those it sends it to (#611).
export function CheckDetail({ check }: { check: PersonCheck }) {
  const detail = checkErrorDetail(check.state);
  return detail ? <div style={{ fontSize: 11, color: '#718096' }}>{detail}</div> : null;
}
