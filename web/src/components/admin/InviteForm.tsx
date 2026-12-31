'use client';

import { useEffect, useRef, useState } from 'react';
import type { AdminPerson, RoleHolding } from '@/lib/clusterNotebook';
import { adminRead, adminWrite } from '@/lib/apiClient';
import { currentRolesLine, inviteRequestBody, prefillEmail } from '@/lib/admin';
import PlaceRolePicker, { type PlaceRole } from './PlaceRolePicker';

// The step's role: at a place by its id, or at a nucleus by its name (a nucleus page has only the name; the route finds
// the id).
export type InvitePreset = PlaceRole | { nucleus: string; role: string };
import { BLUE, INPUT, TALL_BTN as BTN } from './styles';

const PRIMARY: React.CSSProperties = { ...BTN, ...BLUE };
const LABEL: React.CSSProperties = { fontSize: 12, fontWeight: 600, color: '#4a5568', display: 'flex', flexDirection: 'column', gap: 4 };

// An invite error in words; offerReplace after 409 ALREADY_HAS_ACCESS ("{name} already has access.") shows "Replace their login?".
type Outcome = { text: string; offerReplace: boolean } | null;

// The invite form for one person: email (their first SRP email to start with), an optional role, days to expiry
// (Admin → Roles). The caller keys it by person, so a new person starts afresh. `roles` is
// what the person already holds (an invitation never removes them). onSending reports a send in flight; onSent the
// email it went to. The login email is shown and sent only here; it is never written anywhere else.
// preset (#673, Q314): the invite step after a role is given; the role and place are the one just given, so no picker
// and no roles line, and the email comes from the person's details (any role-giver may read them; /api/admin/person
// is Administrators only). aside: shown beside Invite (the step's Defer).
export default function InviteForm({ cluster, person, preset, aside, onSending, onSent }: {
  cluster: string; person: Pick<AdminPerson, 'individual'>; preset?: InvitePreset; aside?: React.ReactNode;
  onSending?: (sending: boolean) => void; onSent: (email: string) => void;
}) {
  const [email, setEmail] = useState('');
  const [value, setValue] = useState<InvitePreset | 'none' | null>(preset ?? 'none');
  const [days, setDays] = useState('30');
  const [roles, setRoles] = useState<RoleHolding[] | null>(null);
  const [sending, setSending] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>(null);
  // Whether the admin has typed in Email; the prefill then never overwrites their text.
  const emailTyped = useRef(false);

  const fromDetails = !!preset;
  useEffect(() => {
    let live = true;
    // On a failure: no prefill and no roles line; the field stays empty and editable.
    const id = encodeURIComponent(person.individual.id);
    const url = fromDetails ? `/api/person-details?individualId=${id}` : `/api/admin/person?id=${id}`;
    void adminRead(url, "Couldn't load this person").then(({ data, error }) => {
      if (!live || error) return;
      if (!fromDetails) setRoles(data.roles ?? []);
      if (!emailTyped.current) setEmail(prefillEmail(data.details));
    });
    return () => { live = false; };
  }, [person.individual.id, fromDetails]);

  // Any edit withdraws a stale "Replace their login?" offer, so a replace always re-sends what the admin last saw.
  const edited = () => setOutcome(null);
  const setSendingBoth = (v: boolean) => { setSending(v); onSending?.(v); };

  const invite = async (replaceExisting: boolean) => {
    if (value === null || sending) return;
    setSendingBoth(true); setOutcome(null);
    const { data, error } = await adminWrite('/api/admin/invitations', 'POST', inviteRequestBody({
      cluster, individualId: person.individual.id, email, value, expiresInDays: days, replaceExisting,
    }), "Couldn't send the invitation");
    setSendingBoth(false);
    if (error) { setOutcome({ text: error, offerReplace: data.code === 'ALREADY_HAS_ACCESS' }); return; }
    onSent(email.trim());
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {roles && <div style={{ fontSize: 13, color: '#4a5568' }}>{currentRolesLine(roles)}</div>}
      <label style={LABEL}>
        Email
        <input type="email" value={email} autoComplete="off"
          onChange={e => { emailTyped.current = true; setEmail(e.target.value); edited(); }} style={INPUT} />
      </label>
      {!preset && <PlaceRolePicker cluster={cluster} optional onChange={v => { setValue(v); edited(); }} />}
      <label style={LABEL}>
        Expires in (days)
        <input type="number" inputMode="numeric" min={1} max={90} value={days}
          onChange={e => { setDays(e.target.value); edited(); }} style={{ ...INPUT, width: 120 }} />
      </label>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" disabled={value === null || sending} onClick={() => invite(false)}
          style={{ ...PRIMARY, opacity: value === null || sending ? 0.5 : 1 }}>
          {sending ? 'Sending…' : 'Invite'}
        </button>
        {aside}
      </div>
      {outcome && (
        <div style={{ color: '#c53030', fontSize: 13, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>{outcome.text}</span>
          {outcome.offerReplace && (
            <button type="button" disabled={sending || value === null} onClick={() => invite(true)} style={BTN}>Replace their login?</button>
          )}
        </div>
      )}
    </div>
  );
}
