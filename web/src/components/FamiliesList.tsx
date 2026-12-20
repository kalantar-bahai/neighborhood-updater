'use client';

import { useEffect, useState } from 'react';
import { apiFetch, readJsonLenient, readJsonStrict, sendJson } from '@/lib/apiClient';
import { PersonName } from './PersonName';
import type { LeavingHousehold, PermissionSet, PersonDetails } from '@/lib/clusterNotebook';
import { childTag, itemPermissions } from '@/lib/parentScope';
import FamilyPicker from './FamilyPicker';
import { BirthdateFix } from './people/BirthdateFix';
import { LeavingFix } from './people/LeavingFix';
import { leavingText } from '@/lib/leaving';
import { individualDisplayName } from '@/lib/personName';
import { PersonDetailsEditor } from './people/PersonDetailsEditor';
import { fetchDetails } from './people/api';
import { addCandidates, familiesCountLabel, FAMILY_SORTS, moveConfirmText, canRemoveMember, filterFamilies, hiddenText, sizeText, sortFamilies, householdNote, srpBadge, startCandidates, type Candidate, type FamilyEntry, type FamilySort } from '@/lib/households';

// The Families card's list: households (and people with no household), searchable by anyone in them.
type PickerState = { entry: FamilyEntry; mode: 'add' | 'start' };
type FamilyAction =
  | { action: 'create'; contactId: string; memberIds: string[] }
  | { action: 'add'; householdId: string; individualId: string; fromHouseholdId?: string }
  | { action: 'remove'; householdId: string; individualId: string }
  | { action: 'contact'; householdId: string; individualId: string }
  | { action: 'retry'; householdId: string }
  | { action: 'take'; householdId: string };

const smallBtn = (disabled: boolean) => ({ minHeight: 44, padding: '4px 12px', borderRadius: 6, fontSize: 13, cursor: disabled ? 'default' : 'pointer', border: '1px solid #cbd5e0', background: 'white', color: disabled ? '#a0aec0' : '#2a4365' }) as const;

// includeChildren: a parent page's "including" view (#189), each entry saying which nucleus it belongs to.
// allPermissions: every nucleus's permissions, so a child's entry is edited with that child's rights (#189).
// Who SRP refused to take out of a family (#489): on the family they left, and on their own row.
const refusedLeaving = (f: FamilyEntry) => (f.leaving ?? []).flatMap(l =>
  l.status === 'REFUSED' && l.individual ? [{ leaving: l, person: { id: l.individual.id, name: individualDisplayName(l.individual) } }] : []);

const sameProblem = (f: FamilyEntry, l: LeavingHousehold) => !!l.code && l.code === f.srpProblem;

export default function FamiliesList({ nucleus, includeChildren = false, allPermissions, refreshKey, canEdit: canEditHere, onChanged, onCount }: { nucleus: string; includeChildren?: boolean; allPermissions?: Record<string, PermissionSet>; refreshKey: number; canEdit: boolean; onChanged: () => void; onCount?: (n: number) => void }) {
  const [families, setFamilies] = useState<FamilyEntry[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<FamilySort>('name');
  const [openKeys, setOpenKeys] = useState<ReadonlySet<string>>(new Set());
  const [picker, setPicker] = useState<PickerState | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});
  const [editing, setEditing] = useState<{ key: string; nucleus: string; details: PersonDetails } | null>(null);

  // The nucleus an entry belongs to: a child's on a parent page, else this one. Its changes are checked there.
  const entryNucleus = (key: string) => families?.find(f => f.key === key)?.nucleus ?? nucleus;
  const canEditEntry = (f: FamilyEntry) => (f.nucleus && f.nucleus !== nucleus && allPermissions
    ? itemPermissions(f.nucleus, allPermissions).canWrite : canEditHere);

  async function run(key: string, body: FamilyAction, personName?: string) {
    setSavingKey(key);
    setErrors(prev => ({ ...prev, [key]: '' }));
    try {
      const res = await sendJson('/api/families', 'POST', { nucleus: entryNucleus(key), ...(personName ? { personName } : {}), ...body });
      await readJsonLenient(res, 'Could not save that change.');
      onChanged();
    } catch (e: unknown) {
      setErrors(prev => ({ ...prev, [key]: e instanceof Error ? e.message : String(e) }));
      onChanged();
    }
    // The busy key stays set until the list re-reads (see the fetch effect), so buttons never act on stale data.
  }

  function pick(c: Candidate) {
    if (!picker || !families) return;
    const { entry, mode } = picker;
    setPicker(null);
    if (mode === 'start') {
      run(entry.key, { action: 'create', contactId: entry.members[0].id, memberIds: [c.id] });
      return;
    }
    if (c.fromHouseholdId && c.familyTitle !== c.name && !window.confirm(moveConfirmText(c.name, c.familyTitle))) return;
    run(entry.key, { action: 'add', householdId: entry.householdId!, individualId: c.id, ...(c.fromHouseholdId ? { fromHouseholdId: c.fromHouseholdId } : {}) }, c.name);
  }

  useEffect(() => {
    let live = true;
    apiFetch(`/api/families?nucleus=${encodeURIComponent(nucleus)}${includeChildren ? '&includeChildren=1' : ''}`)
      .then(async res => {
        const data = await readJsonStrict(res, 'Failed to load families');
        if (live) { setFamilies(data.families); setLoadError(''); setSavingKey(null); onCount?.(data.families.length); }
      })
      .catch((e: unknown) => { if (live) { setLoadError(e instanceof Error ? e.message : String(e)); setSavingKey(null); } });
    return () => { live = false; };
  }, [nucleus, includeChildren, refreshKey, onCount]);

  if (loadError) return <div style={{ fontSize: 13, color: '#c53030', marginTop: 12 }}>{loadError}</div>;
  if (!families) return <div style={{ fontSize: 13, color: '#718096', marginTop: 12 }}>Loading families…</div>;

  const shown = sortFamilies(filterFamilies(families, query), sortBy);

  return (
    <div style={{ marginTop: 16 }}>
      {/* Same control row as the People card: a compact dropdown, then search (owner, 2026-11-27). */}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
        <select value={sortBy} onChange={e => setSortBy(e.target.value as FamilySort)} aria-label="Sort families" style={{ width: 'auto' }}>
          {FAMILY_SORTS.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}
        </select>
        <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Name or address…" aria-label="Search names or addresses" style={{ flex: 1, minWidth: 120 }} />
      </div>
      {shown.length === 0 && query.trim() && (
        <div style={{ fontSize: 13, color: '#718096' }}>No matches.</div>
      )}
      {families.length === 0 && !query.trim() && (
        <div style={{ fontSize: 13, color: '#718096' }}>No people in this nucleus yet.</div>
      )}
      {/* Same height as the People card's list: about 10 rows, then it scrolls (owner, 2026-11-27). */}
      <div style={{ maxHeight: 360, overflowY: 'auto' }}>
        {shown.map(f => {
          const open = openKeys.has(f.key);
          const hidden = hiddenText(f.hidden);
          const badge = srpBadge(f.srpState);
          const busy = savingKey === f.key;
          const isHousehold = f.householdId !== null;
          const canEdit = canEditEntry(f);
          return (
            <div key={f.key} style={{ borderBottom: '1px solid #e2e8f0' }}>
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpenKeys(prev => { const next = new Set(prev); if (!next.delete(f.key)) next.add(f.key); return next; })}
                style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: 44, padding: '6px 4px', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', font: 'inherit' }}
              >
                <span style={{ fontSize: 11, color: '#4a5568' }}>{open ? '▼' : '▶'}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 14, color: '#2d3748' }}>
                    {f.title}{f.nucleus && <span style={{ color: '#718096' }}>{childTag(nucleus, f.nucleus)}</span>}
                  </span>
                  <span style={{ display: 'block', fontSize: 12, color: '#718096' }}>{f.address ?? 'No address in SRP'}</span>
                  {/* SRP's problem (red), or what the family needs before SRP can take it, as a next step (#280). */}
                  {(() => {
                    const note = householdNote(f, canEdit);
                    if (!note) return null;
                    return note.tone === 'problem'
                      ? <span style={{ display: 'block', fontSize: 12, color: '#c53030' }}>{note.text}{canEdit && !open ? ' Open the family to fix it.' : ''}</span>
                      : <span style={{ display: 'block', fontSize: 12, color: '#4a5568' }}>{note.text}</span>;
                  })()}
                  {refusedLeaving(f).map(l => (
                    <span key={l.person.id} style={{ display: 'block', fontSize: 12, color: '#c53030' }}>{leavingText(l.leaving, l.person.name, canEdit, isHousehold ? { problem: f.srpProblem } : undefined)}{canEdit && !open && !sameProblem(f, l.leaving) ? (isHousehold ? ' Open the family to fix it.' : ' Open to fix it.') : ''}</span>
                  ))}
                </span>
                {/* On the person's own row only: their family shows its own badge. */}
                {!isHousehold && f.leaving?.filter(l => l.status === 'WAITING').map(l => {
                  const text = leavingText(l, f.title, false);
                  return <span key="leaving" role="img" aria-label={text} title={text}>⏳</span>;
                })}
                {badge && <span style={{ fontSize: 11, color: '#744210', background: '#fefcbf', borderRadius: 8, padding: '1px 6px', whiteSpace: 'nowrap' }}>{badge}</span>}
                <span style={{ fontSize: 11, color: '#4a5568', background: '#edf2f7', borderRadius: 8, padding: '1px 6px', whiteSpace: 'nowrap' }}>{sizeText(f.size)}</span>
              </button>
              {open && (
                <div style={{ padding: '0 4px 10px 23px', fontSize: 13, color: '#4a5568' }}>
                  {f.members.map(m => {
                    const removable = canRemoveMember(f, m.id);
                    return (
                      <div key={m.id} style={{ padding: '2px 0' }}>
                        {m.isContact ? '★ ' : ''}<PersonName name={m.name} inSrp={m.inSrp} />
                        {canEdit && isHousehold && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                            {!m.isContact && (
                              <button type="button" disabled={busy} style={smallBtn(busy)}
                                onClick={() => run(f.key, { action: 'contact', householdId: f.householdId!, individualId: m.id }, m.name)}>Make contact</button>
                            )}
                            <button type="button" disabled={busy || !removable} style={smallBtn(busy || !removable)}
                              onClick={() => run(f.key, { action: 'remove', householdId: f.householdId!, individualId: m.id }, m.name)}>Remove</button>
                            {!removable && (
                              <span style={{ fontSize: 12, color: '#718096' }}>To remove {m.name}, make someone else the contact first.</span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {hidden && <div style={{ color: '#718096', marginTop: 2 }}>{hidden}</div>}
                  {canEdit && (
                    <button type="button" disabled={busy} style={{ ...smallBtn(busy), marginTop: 6 }}
                      onClick={() => setPicker({ entry: f, mode: isHousehold ? 'add' : 'start' })}>
                      {isHousehold ? 'Add someone…' : 'Start a family with…'}
                    </button>
                  )}
                  {/* The family's own buttons below cover a leaving refused for the same reason: SRP takes the family as a whole. */}
                  {canEdit && refusedLeaving(f).filter(l => !sameProblem(f, l.leaving)).map(l => (
                    <LeavingFix key={l.person.id} leaving={l.leaving} person={l.person} others={isHousehold ? f.members.filter(m => m.inSrp) : undefined} nucleus={entryNucleus(f.key)} onSent={onChanged} />
                  ))}
                  {/* SRP doesn't say whose birthdate it is (#486), so each member SRP has, the contact first: family changes are saved through them. */}
                  {canEdit && f.srpProblem === 'BIRTHDATE_MISMATCH' && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
                      {f.members.filter(m => m.inSrp).sort((a, b) => Number(b.isContact) - Number(a.isContact)).map(m => <BirthdateFix key={m.id} id={m.id} name={m.name} nucleus={entryNucleus(f.key)} />)}
                    </div>
                  )}
                  {canEdit && isHousehold && f.srpProblem && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
                      <button type="button" disabled={busy} style={smallBtn(busy)}
                        onClick={() => { if (f.srpProblem === 'SRP_CONFLICT' && !window.confirm('Replace the changes made in SRP with this family?')) return; run(f.key, { action: 'retry', householdId: f.householdId! }); }}>
                        {f.srpProblem === 'SRP_CONFLICT' ? 'Keep ours' : 'Send again'}
                      </button>
                      <button type="button" disabled={busy} style={smallBtn(busy)}
                        onClick={() => { if (window.confirm("Use SRP's version? This family will be replaced by what SRP has on the next update. People only in Nucleus Assistant leave the family now.")) run(f.key, { action: 'take', householdId: f.householdId! }); }}>
                        Use SRP&apos;s version
                      </button>
                    </div>
                  )}
                  {(() => {
                    // The person the family's note is about, to fix their details or address here (#282).
                    const edit = canEdit ? householdNote(f, canEdit)?.edit : undefined;
                    return edit && (
                      <button type="button" disabled={busy} style={{ ...smallBtn(busy), marginTop: 6 }} onClick={async () => {
                        const d = await fetchDetails(entryNucleus(f.key), edit.id).catch(() => null);
                        if (d?.status === 'ok' && d.details) setEditing({ key: f.key, nucleus: entryNucleus(f.key), details: d.details });
                        else setErrors(e => ({ ...e, [f.key]: d?.error || "Couldn't load their details." }));
                      }}>Edit {edit.name}&apos;s details</button>
                    );
                  })()}
                  {errors[f.key] && <div role="alert" style={{ color: '#c53030', marginTop: 6 }}>{errors[f.key]}</div>}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {/* Outside the scrolling list, like the People card's count. */}
      {families.length > 0 && (
        <div style={{ fontSize: 12, color: '#718096', borderTop: '1px solid #e2e8f0', paddingTop: 4, marginTop: 2 }}>
          {familiesCountLabel(shown.length, families.length)}
        </div>
      )}
      {picker && (
        <FamilyPicker
          note={picker.mode === 'start' ? 'Only people not yet in a family are listed.' : undefined}
          title={picker.mode === 'add' ? 'Add someone' : `Start a family with ${picker.entry.title}`}
          candidates={picker.mode === 'add' ? addCandidates(families, picker.entry.key) : startCandidates(families, picker.entry.key)}
          onPick={pick}
          onClose={() => setPicker(null)}
        />
      )}
      {editing && (
        <PersonDetailsEditor nucleus={editing.nucleus} details={editing.details} inSrp={editing.details.individual.inSrp} householdSize={families?.find(f => f.key === editing.key)?.size ?? 1}
          onSaved={() => { setEditing(null); onChanged(); }} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}
