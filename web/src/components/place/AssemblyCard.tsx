import { useState } from 'react';
import { readJson, sendJson } from '@/lib/apiClient';
import InviteStep, { firstNameOf, useInviteStep } from '../access/InviteStep';
import { assemblyDot, OFFICES, officeHolder, officesFrom, officesText, ownTitles, type Assembly, type HeldOffice, type Office } from '@/lib/assembly';
import type { PlacePerson } from '@/lib/placeLists';
import { ICON, PencilIcon } from '../PersonMenu';
import { PersonName } from '../PersonName';
import { ColorDot } from '../SrpBadge';
import PlaceList, { LIST_ROW, ListControls, MUTED } from './PlaceList';
import type { OpenPerson } from './lists';
import { Modal, closeGuard, btn } from '@kalantar-bahai/activity-ui';

type Who = { id: string; name: string };
const BIG: React.CSSProperties = { fontSize: 15, padding: '8px 14px', minHeight: 44 };
const ERROR: React.CSSProperties = { fontSize: 13, color: '#c53030' };
const PANEL: React.CSSProperties = { background: 'white', borderRadius: 10, width: '100%', maxWidth: 420, maxHeight: '90vh', overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 12 };

// The Assembly of a locality (#496). Every change answers with the Assembly as it now is, which the page then holds;
// null when the user took themselves off and can't see it any more.
export default function AssemblyCard({ placeId, placeName, cluster, assembly, onChanged, onOpenPerson }: {
  placeId: string; placeName: string; cluster: string; assembly: Assembly; onChanged: (a: Assembly | null) => void; onOpenPerson: (p: OpenPerson) => void;
}) {
  // The member being changed or added; adding: first finding the person.
  const [editing, setEditing] = useState<Who | null>(null);
  const [finding, setFinding] = useState(false);

  // The invite step after someone joins (#673, Q314): a member holds LSA at the locality; InviteStep decides.
  const invite = useInviteStep();

  async function send(body: object): Promise<void> {
    const joining = 'individualId' in body && (body as { action?: string }).action === 'member' && !assembly.members.some(m => m.id === (body as { individualId: string }).individualId);
    const who = editing;
    const { assembly: next } = await readJson(await sendJson('/api/place/assembly', 'POST', { id: placeId, ...body }), "Couldn't save that change.") as { assembly: Assembly | null };
    onChanged(next);
    if (joining && who) invite.offer({ id: who.id, firstName: firstNameOf(who.name) }, 'LSA', { entityId: placeId });
  }

  return (
    <>
      <div>
        {assembly.members.length === 0 && <div style={MUTED}>No members recorded.</div>}
        {assembly.members.map(m => {
          const offices = officesText(m.offices);
          // The dot is their Assembly tag's in SRP (#535), in place of the person's own: red covers not in SRP too.
          const body = <>{m.name}<ColorDot dot={assemblyDot(m)} />{offices && <span style={{ display: 'block', fontSize: 12, color: '#718096' }}>{offices}</span>}</>;
          return (
            <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 8, borderBottom: '1px solid #edf2f7' }}>
              {m.canOpen
                ? <button type="button" style={{ ...LIST_ROW, flex: 1, minWidth: 0, borderBottom: 'none', cursor: 'pointer' }} onClick={() => onOpenPerson({ id: m.id, name: m.name, nucleus: null, householdSize: 0, inSrp: m.inSrp })}>{body}</button>
                : <div style={{ ...LIST_ROW, flex: 1, minWidth: 0, borderBottom: 'none' }}>{body}</div>}
              {assembly.canEdit && <button type="button" aria-label={`Change ${m.name}'s offices`} title="Offices" style={{ ...ICON, margin: '4px 0' }} onClick={() => setEditing(m)}><PencilIcon /></button>}
            </div>
          );
        })}
      </div>
      {assembly.canEdit && <button type="button" style={{ ...btn('white', '#2b6cb0', '#bee3f8'), ...BIG, marginTop: 10 }} onClick={() => setFinding(true)}>+ Add a member</button>}
      {invite.step && <InviteStep key={invite.step.key} cluster={cluster} step={invite.step} />}
      {finding && <FindMember placeId={placeId} members={assembly.members.map(m => m.id)} onClose={() => setFinding(false)} onPick={p => { setFinding(false); setEditing(p); }} />}
      {editing && <MemberDialog key={editing.id} person={editing} placeName={placeName} assembly={assembly} send={send} onClose={() => setEditing(null)} />}
    </>
  );
}

// Anyone of the place who isn't a member yet.
function FindMember({ placeId, members, onPick, onClose }: { placeId: string; members: string[]; onPick: (p: Who) => void; onClose: () => void }) {
  const [sort, setSort] = useState('FAMILY_NAME');
  const [search, setSearch] = useState('');
  return (
    <Modal portal onBackdropClick={onClose} onEscape={onClose} role="dialog" aria-modal="true" aria-label="Add a member" style={PANEL}>
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <strong style={{ flex: 1 }}>Add a member</strong>
        <button type="button" style={{ ...btn('white', '#4a5568', '#cbd5e0'), ...BIG }} onClick={onClose}>Cancel</button>
      </div>
      <div>
        <ListControls label="people" placeholder="Name…" sort={sort} onSort={setSort} onSearch={setSearch} sorts={[['FAMILY_NAME', 'Family name'], ['FIRST_NAME', 'First name']]} />
        <PlaceList<PlacePerson> placeId={placeId} none="No matches." query={{ kind: 'people', side: 'EVERYONE', registered: 'ALL', search, sort, finished: false }}>
          {p => {
            const member = members.includes(p.id);
            return (
              <button key={p.id} type="button" disabled={member} style={{ ...LIST_ROW, cursor: member ? 'default' : 'pointer', color: member ? '#718096' : '#2d3748' }} onClick={() => onPick({ id: p.id, name: p.name })}>
                <PersonName name={sort === 'FAMILY_NAME' ? p.familyFirst : p.name} inSrp={p.inSrp} />{member && ' · member'}
              </button>
            );
          }}
        </PlaceList>
      </div>
    </Modal>
  );
}

// A member's offices, for someone being added too; and taking a member off.
function MemberDialog({ person, placeName, assembly, send, onClose }: {
  person: Who; placeName: string; assembly: Assembly; send: (body: object) => Promise<void>; onClose: () => void;
}) {
  const member = assembly.members.find(m => m.id === person.id);
  const held: HeldOffice[] = member?.offices ?? [];
  // One of the five at most: SRP keeps one tag a person (#535).
  const before = held.find(o => o.office)?.office ?? null;
  const [picked, setPicked] = useState<Office | null>(before);
  const [own, setOwn] = useState(ownTitles(held));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dirty = own !== ownTitles(held) || picked !== before;
  const close = closeGuard(onClose, dirty);

  async function run(body: object) {
    setBusy(true); setError('');
    try { await send({ individualId: person.id, ...body }); onClose(); } catch (e: unknown) { setError(e instanceof Error ? e.message : "Couldn't save that change."); setBusy(false); }
  }
  function remove() {
    if (window.confirm(`Remove ${person.name} from the Assembly? They lose their offices, and what they could see here as a member.`)) void run({ action: 'remove' });
  }

  return (
    <Modal as="form" portal dirty={dirty} onBackdropClick={onClose} onEscape={onClose} role="dialog" aria-modal="true" aria-label={person.name} style={PANEL}
      onSubmit={e => { e.preventDefault(); void run({ action: 'member', offices: officesFrom(picked ? [picked] : [], own) }); }}>
      <strong>{person.name}</strong>
      {/* Joining gives access, so it says so before Add. */}
      {!member && <div style={{ fontSize: 13, color: '#4a5568' }}>As a member they can open {placeName}&apos;s page and see the contact details of people who live there.</div>}
      <div role="radiogroup" aria-label="Office">
        {[[null, 'No office'] as const, ...OFFICES].map(([key, label]) => {
          const holder = key && officeHolder(assembly, key, person.id);
          return (
            <label key={key ?? 'none'} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, fontSize: 15, color: holder ? '#718096' : '#2d3748' }}>
              <input type="radio" name="office" disabled={busy || !!holder} checked={picked === key} style={{ width: 18, height: 18 }}
                onChange={() => setPicked(key)} />
              {label}{holder && ` (${holder})`}
            </label>
          );
        })}
      </div>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, color: '#4a5568' }}>Other offices
        <input value={own} disabled={busy} placeholder="In the Assembly’s own words, …" onChange={e => setOwn(e.target.value)} style={{ fontSize: 16, padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e0' }} />
      </label>
      {error && <div role="alert" style={ERROR}>{error}</div>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        {member && <button type="button" disabled={busy} onClick={remove} style={{ ...btn('white', '#c53030', '#feb2b2'), ...BIG, marginRight: 'auto' }}>Remove</button>}
        <button type="button" disabled={busy} onClick={close} style={{ ...btn('white', '#4a5568', '#cbd5e0'), ...BIG }}>Cancel</button>
        <button type="submit" disabled={busy || (!!member && !dirty)} style={{ ...btn('#3182ce', 'white'), ...BIG, fontWeight: 600, opacity: busy || (member && !dirty) ? 0.6 : 1 }}>{busy ? 'Saving…' : member ? 'Save' : 'Add'}</button>
      </div>
    </Modal>
  );
}
