import type { NamedCounts } from './clusterNotebook';

// The number on a Home card (owner 2026-12-04, #292): named devotional hosts plus named educational facilitators, the
// Overview's "(x)" figures added (someone who does both counts twice). Confirmed with cluster-notebook 2026-12-04: a
// parent's counts include its Neighborhood descendants; a Network or Population counts itself; never null for a
// nucleus that has them. null here only when the list reply carries no counts.
export const HOSTS_PLUS_FACILITATORS_LABEL = 'hosting devotionals + facilitating activities';

export function hostsPlusFacilitators(nc: Pick<NamedCounts, 'devotionalHosts' | 'educationalFacilitators'> | null | undefined): number | null {
  return nc ? nc.devotionalHosts + nc.educationalFacilitators : null;
}
