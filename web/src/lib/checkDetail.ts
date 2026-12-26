import type { SrpFollow } from '@kalantar-bahai/activity-ui';

// Confirmed with cluster-notebook 2026-12-26 (their #675; na #611): a failed person check may carry errorDetail, our own
// labels only (stage, srp-client operation, field), never SRP's message text, and only for Administrators and CSOs.
// The one grey line under "Couldn't check.": null when there is none to show.
export function checkErrorDetail(state: SrpFollow): string | null {
  const s = state.s as (SrpFollow['s'] & { errorDetail?: string | null }) | null;
  if (s?.status !== 'FAILED') return null;
  return s.errorDetail?.trim() || null;
}
