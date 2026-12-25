import type { Individual } from './clusterNotebook';
import type { Worker } from '@/types';
import { individualDisplayName } from '@kalantar-bahai/activity-ui';

// Role holders as the page shows them, the same from the nucleus load and from /api/workers (#379): one mapping, not
// two. inSrp (cluster-notebook #427) is for the SRP dot after the name.
export function toWorkers(individuals: Individual[]): Worker[] {
  return individuals.map(ind => ({ id: ind.id, name: individualDisplayName(ind), email: ind.email, inSrp: ind.inSrp }));
}
