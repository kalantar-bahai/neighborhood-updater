import { request } from './request';

// Confirmed with cluster-notebook 2026-12-02 (their #190, stage 5): a short warning on a person, kept in our app only and
// never sent to SRP. reason is null unless the caller is an Administrator or CSO of the person's cluster; only they may
// set or clear one (canEdit). Setting again replaces it; the same values change nothing. Text is trimmed.
export interface Caution { warning: string; reason: string | null; setAt: string; canEdit: boolean }
export const CAUTION_SELECTION = 'warning reason setAt canEdit';

export async function setCaution(individualId: string, warning: string, reason: string | null): Promise<Caution> {
  const mutation = `
    mutation SetCaution($individualId: String!, $warning: String!, $reason: String) {
      setCaution(individualId: $individualId, warning: $warning, reason: $reason) { ${CAUTION_SELECTION} }
    }
  `;
  return (await request<{ setCaution: Caution }>(mutation, { individualId, warning, reason })).setCaution;
}

// False when none was set.
export async function clearCaution(individualId: string): Promise<boolean> {
  const mutation = `
    mutation ClearCaution($individualId: String!) {
      clearCaution(individualId: $individualId)
    }
  `;
  return (await request<{ clearCaution: boolean }>(mutation, { individualId })).clearCaution;
}
