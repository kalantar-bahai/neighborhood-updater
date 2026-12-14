'use client';

import { individualDisplayName } from '@/lib/personName';
import { PersonName } from '../PersonName';
import { useImperativeHandle, useRef, useState } from 'react';
import type { AdminPerson, Invitation } from '@/lib/clusterNotebook';
import { adminPersonDetail, adminPersonTags, canResendOrCancel, invitationLine, invitationStatusWord, splitInvitations } from '@/lib/admin';
import PersonFinder from './PersonFinder';
import InviteForm from './InviteForm';
import CollapsibleCard from '../CollapsibleCard';
import { useClusterList } from './useClusterList';
import { useInvitationActions } from './useInvitationActions';
import { TAG, TALL_BTN as BTN } from './styles';

// The person picked for the form; `seq` changes on every pick and keys the form so it starts afresh.
type Form = { person: AdminPerson; seq: number };

// Invite a person by email, optionally with a role, and list this cluster's invitations (spec: admin page,
// Invite card). The card is keyed by cluster in AdminClient, so switching cluster remounts it and clears the form.
// The login email is shown and sent only here; it is never written anywhere else.
export interface InviteHandle { start(p: AdminPerson): void }

export default function InviteCard({ cluster, ref, onInvitationsChanged }: { cluster: string; ref?: React.Ref<InviteHandle>; onInvitationsChanged?: () => void }) {
  const [open, setOpen] = useState(true);
  const rootRef = useRef<HTMLDivElement>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [sending, setSending] = useState(false);
  // Mirrors `sending` so the imperative start() can read it without stale state.
  const sendingRef = useRef(false);
  const setSendingBoth = (v: boolean) => { sendingRef.current = v; setSending(v); };
  // "Invitation sent to {email}." Kept after the form closes, until the next pick.
  const [sent, setSent] = useState('');

  const { list: invitations, loadError, reload } = useClusterList<Invitation>(
    `/api/admin/invitations?cluster=${encodeURIComponent(cluster)}`, 'invitations', "Couldn't load invitations");
  const { busy, errors: rowErrors, act } = useInvitationActions(cluster, reload, onInvitationsChanged);
  // "Past invitations" (accepted, expired, cancelled) starts collapsed.
  const [showPast, setShowPast] = useState(false);

  // The pick now showing. A send for an earlier pick only re-reads the lists, so A's outcome never lands on B.
  const pickSeq = useRef(0);

  const pick = (p: AdminPerson) => {
    const seq = ++pickSeq.current;
    setForm({ person: p, seq });
    setSent(''); setSendingBoth(false);
  };

  // Invite… on another card: open this card, replace any half-filled form with that person (as Change person would), show it.
  useImperativeHandle(ref, () => ({
    start(p: AdminPerson) {
      if (sendingRef.current) return;
      setOpen(true);
      pick(p);
      rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
  }));

  const changePerson = () => { pickSeq.current++; setForm(null); setSendingBoth(false); };

  // Sent, but the admin has since picked someone else: the form is theirs now, yet the lists must still re-read.
  const sentFor = (seq: number, email: string) => {
    if (pickSeq.current === seq) { pickSeq.current++; setForm(null); setSent(`Invitation sent to ${email}.`); }
    void reload();
    onInvitationsChanged?.();
  };

  const formView = (f: Form) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 14, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <strong><PersonName name={individualDisplayName(f.person.individual)} inSrp={f.person.individual.inSrp} />{adminPersonDetail(f.person) && ` · ${adminPersonDetail(f.person)}`}</strong>
          {adminPersonTags(f.person).map(t => <span key={t} style={TAG}>{t}</span>)}
        </span>
        <button type="button" disabled={sending} onClick={changePerson} style={BTN}>Change person</button>
      </div>
      <InviteForm key={f.seq} cluster={cluster} person={f.person}
        onSending={v => { if (pickSeq.current === f.seq) setSendingBoth(v); }} onSent={email => sentFor(f.seq, email)} />
    </div>
  );

  const invitationRow = (i: Invitation) => {
    const rowBusy = !!busy[i.id];
    return (
      <div key={i.id} style={{ padding: '8px 0', borderTop: '1px solid #edf2f7' }}>
        <div style={{ fontSize: 14, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>{invitationLine(i)}</span>
          <span style={TAG}>{invitationStatusWord(i.status, i.replacedBy)}</span>
        </div>
        {canResendOrCancel(i.status) && (
          <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
            <button type="button" disabled={rowBusy} onClick={() => act(i, 'resend')} style={BTN}>{busy[i.id] === 'resend' ? 'Resending…' : 'Resend'}</button>
            <button type="button" disabled={rowBusy} onClick={() => act(i, 'cancel')} style={BTN}>{busy[i.id] === 'cancel' ? 'Cancelling…' : 'Cancel'}</button>
          </div>
        )}
        {rowErrors[i.id] && <div style={{ color: '#c53030', fontSize: 13, marginTop: 6 }}>{rowErrors[i.id]}</div>}
      </div>
    );
  };

  return (
    <CollapsibleCard
      title="Invite"
      open={open}
      onToggle={() => setOpen(o => !o)}
      keepBody
      ref={rootRef}
    >
      {form ? formView(form) : <PersonFinder cluster={cluster} allowAdd onPick={pick} />}
      {sent && <div style={{ color: '#276749', fontSize: 13, marginTop: 8 }}>{sent}</div>}

      <div style={{ fontSize: 14, fontWeight: 600, color: '#2d3748', marginTop: 16 }}>Invitations</div>
      {loadError && <div style={{ color: '#c53030', fontSize: 13 }}>{loadError}</div>}
      {!invitations && !loadError && <div style={{ fontSize: 12, color: '#718096' }}>Loading…</div>}
      {invitations && invitations.length === 0 && <div style={{ fontSize: 13, color: '#718096' }}>No invitations in this cluster.</div>}
      {invitations && (() => {
        const { pending, past } = splitInvitations(invitations);
        return (
          <>
            {invitations.length > 0 && pending.length === 0 && <div style={{ fontSize: 13, color: '#718096' }}>No pending invitations.</div>}
            {pending.map(invitationRow)}
            {past.length > 0 && (
              <button type="button" onClick={() => setShowPast(v => !v)} aria-expanded={showPast}
                style={{ background: 'none', border: 'none', padding: '8px 0', minHeight: 44, cursor: 'pointer', fontSize: 13, color: '#4a5568', textAlign: 'left' }}>
                <span style={{ fontSize: 11, marginRight: 6 }}>{showPast ? '▼' : '▶'}</span>Past invitations ({past.length})
              </button>
            )}
            {showPast && past.map(invitationRow)}
          </>
        );
      })()}
    </CollapsibleCard>
  );
}
