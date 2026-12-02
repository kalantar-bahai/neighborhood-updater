// The caution form's checks (stage 5). Limits confirmed with cluster-notebook 2026-12-02 (their #190), after trimming.
// Browser-safe: no server imports.
export const CAUTION_WARNING_MAX = 200;
export const CAUTION_REASON_MAX = 1000;

export function validateCaution(warning: string, reason: string): { warning?: string; reason?: string } {
  const errors: { warning?: string; reason?: string } = {};
  const w = warning.trim();
  if (!w) errors.warning = 'Enter a warning';
  else if (w.length > CAUTION_WARNING_MAX) errors.warning = `${CAUTION_WARNING_MAX} characters at most`;
  if (reason.trim().length > CAUTION_REASON_MAX) errors.reason = `${CAUTION_REASON_MAX.toLocaleString('en-US')} characters at most`;
  return errors;
}
