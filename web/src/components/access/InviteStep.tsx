'use client';

import { useCallback, useEffect, useState } from 'react';
import { btn } from '@kalantar-bahai/activity-ui';
import type { PersonAccess } from '@/lib/clusterNotebook';
import { adminRead, adminWrite } from '@/lib/apiClient';
import { deferredLine, inviteHeading, inviteStepView } from '@/lib/inviteStep';
import InviteForm, { type InvitePreset } from '../admin/InviteForm';

// The invite step after a role is given (#673, owner Q314; cluster-notebook #810), the same in every place that gives
// a role: the People card's ticks (under the whole tick list, Q3), Manage access, the Accompanying/Contact/ABM-Assistant
// lists, the Assembly card and Admin → Roles' "+ Add role". Shown only for a role in cluster-notebook's accessRoles,
// to someone with no account and no live invitation, and only when cluster-notebook lets the caller invite them.
// Deferred: the grey line instead (Q2). Nothing shows until the person and the roles have been read (no flash), and a
// failed read shows nothing: the role was given; the step is only an offer.

export type StepPerson = { id: string; firstName: string };
// "Jane" from "Jane Example" (the heading's name).
export const firstNameOf = (name: string) => name.trim().split(/\s+/)[0] ?? name;
// at: the place the role was given, by id, or a nucleus by its name.
export type StepAt = { entityId: string } | { nucleus: string };
export type Step = { person: StepPerson; role: string; at: StepAt; key: number };

// Which places' code offers the step: one call after its own save succeeds. A later give replaces the step (two quick
// ticks: one step, for the last role).
export function useInviteStep() {
  const [step, setStep] = useState<Step | null>(null);
  const offer = useCallback((person: StepPerson, role: string, at: StepAt) => {
    setStep(s => ({ person, role, at, key: (s?.key ?? 0) + 1 }));
  }, []);
  const close = useCallback(() => setStep(null), []);
  return { step, offer, close };
}

// The access roles, read once per page.
let accessRoles: Promise<string[]> | null = null;
function readAccessRoles(): Promise<string[]> {
  accessRoles ??= adminRead('/api/access/roles', "Couldn't load the roles").then(({ data, error }) => {
    if (error) { accessRoles = null; return []; }
    return data.roles as string[];
  });
  return accessRoles;
}

const BOX: React.CSSProperties = { border: '1px solid #bee3f8', background: '#ebf8ff', borderRadius: 6, padding: 8, fontSize: 13, display: 'flex', flexDirection: 'column', gap: 8 };
const LINK: React.CSSProperties = { background: 'none', border: 'none', padding: 0, color: '#3182ce', textDecoration: 'underline', cursor: 'pointer', fontSize: 12 };

export function InviteBox({ cluster, person, role, at, canDefer, deferring, error, onDefer, onSent }: {
  cluster: string; person: StepPerson; role: string; at: StepAt; canDefer: boolean; deferring: boolean; error: string;
  onDefer: () => void; onSent: (email: string) => void;
}) {
  return (
    <div style={BOX}>
      <div style={{ fontWeight: 600 }}>{inviteHeading(role, person.firstName)}</div>
      <InviteForm cluster={cluster} person={{ individual: { id: person.id } } as never} preset={{ role, ...at } as InvitePreset} onSent={onSent}
        aside={canDefer && (
          <button type="button" disabled={deferring} onClick={onDefer}
            style={{ ...btn('white', '#4a5568', '#cbd5e0'), minHeight: 44, opacity: deferring ? 0.5 : 1 }}>Defer</button>
        )} />
      {error && <div role="alert" style={{ color: '#c53030', fontSize: 13 }}>{error}</div>}
    </div>
  );
}

export function DeferredLine({ deferredAt, onInvite }: { deferredAt: string; onInvite: () => void }) {
  return (
    <div style={{ fontSize: 12, color: '#718096' }}>
      {deferredLine(deferredAt)} · <button type="button" onClick={onInvite} style={LINK}>Invite</button>
    </div>
  );
}

export default function InviteStep({ cluster, step, onClose }: { cluster: string; step: Step; onClose?: () => void }) {
  const { person, role, at } = step;
  const [loaded, setLoaded] = useState(false);
  const [access, setAccess] = useState<PersonAccess | null>(null);
  const [grants, setGrants] = useState(false);
  const [open, setOpen] = useState(false); // the deferred line's Invite reopens the box
  const [deferring, setDeferring] = useState(false);
  const [error, setError] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const url = `/api/access?individualId=${encodeURIComponent(person.id)}&cluster=${encodeURIComponent(cluster)}`;
    void Promise.all([adminRead(url, "Couldn't load this person's access"), readAccessRoles()]).then(([a, roles]) => {
      if (!live) return;
      setAccess(a.error ? null : (a.data.access as PersonAccess | null));
      setGrants(roles.includes(role));
      setLoaded(true);
    });
    return () => { live = false; };
  }, [cluster, person.id, role]);

  const defer = async () => {
    if (deferring) return;
    setDeferring(true); setError('');
    const { data, error } = await adminWrite('/api/access/defer', 'POST', { cluster, individualId: person.id, deferred: true }, "Couldn't defer the invitation");
    setDeferring(false);
    if (error) { setError(error); return; }
    setAccess(a => (a ? { ...a, invitationState: 'DEFERRED', deferral: data.deferral } : a));
    setOpen(false);
  };

  if (!loaded) return null;
  if (sentTo !== null) return <div role="status" style={{ fontSize: 12, color: '#2f855a' }}>✓ invited {sentTo}</div>;
  const view = inviteStepView(access, grants);
  if (view === null) return null;
  if (view === 'deferred' && !open && access?.deferral) return <DeferredLine deferredAt={access.deferral.deferredAt} onInvite={() => setOpen(true)} />;
  return (
    <InviteBox cluster={cluster} person={person} role={role} at={at}
      canDefer={!!access?.canDefer && access.invitationState !== 'DEFERRED'} deferring={deferring} error={error}
      onDefer={() => void defer()} onSent={email => { setSentTo(email); onClose?.(); }} />
  );
}
