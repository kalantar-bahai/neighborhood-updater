import { useState } from 'react';
import type { Invitation } from '@/lib/clusterNotebook';
import { adminWrite } from '@/lib/apiClient';
import { cancelInvitationConfirm } from '@/lib/admin';

// Resend and Cancel on an invitation (the Invite card and Test Roles). Busy is per invitation id; errors are under
// `row` (the invitation id unless given: Test Roles keys them by person, as a NOT_PENDING invitation leaves its row). reload re-reads the invitations; onChanged runs when the set of invitations
// changed (cancelled, an expired one resent as a new one, or NOT_PENDING: changed meanwhile).
export function useInvitationActions(cluster: string, reload: () => Promise<unknown>, onChanged?: () => void) {
  const [busy, setBusy] = useState<Record<string, 'resend' | 'cancel'>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  const setBusyFor = (id: string, what: 'resend' | 'cancel' | null) =>
    setBusy(b => { const n = { ...b }; if (what) n[id] = what; else delete n[id]; return n; });
  const setErrorFor = (id: string, text: string) =>
    setErrors(e => { const n = { ...e }; if (text) n[id] = text; else delete n[id]; return n; });

  const act = async (i: Invitation, action: 'resend' | 'cancel', row: string = i.id) => {
    if (busy[i.id]) return;
    if (action === 'cancel' && !window.confirm(cancelInvitationConfirm(i.email))) return;
    setBusyFor(i.id, action); setErrorFor(row, '');
    const { data, error: failure } = await adminWrite('/api/admin/invitations', 'PATCH', { cluster, id: i.id, action },
      action === 'resend' ? "Couldn't resend the invitation" : "Couldn't cancel the invitation");
    // NOT_PENDING: it was accepted or cancelled meanwhile, so the list is out of date; re-read it.
    const reread = !failure || data.code === 'NOT_PENDING';
    // Resending an expired invitation sends a new one and marks the old one replaced (cluster-notebook, 2026-11-29).
    const changed = failure ? data.code === 'NOT_PENDING' : action === 'cancel' || i.status === 'EXPIRED';
    if (failure) setErrorFor(row, failure);
    if (reread) await reload();
    if (changed) onChanged?.();
    setBusyFor(i.id, null);
  };

  return { busy, errors, act };
}
