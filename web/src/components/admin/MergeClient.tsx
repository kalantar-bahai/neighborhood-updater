'use client';

import { useEffect, useRef, useState } from 'react';
import type { AdminCluster, AdminPerson, MergeField, MergePreview, PersonMerge } from '@/lib/clusterNotebook';
import { adminRead, adminWrite, apiFetch } from '@/lib/apiClient';
import { individualDisplayName } from '@/lib/personName';
import { keeperRecords, bookLines, booksSummary, abandonText, needsSrpCheck, outOfReachLines, srpCheckFailed, activityEntryText, byHandLines, canAbandon, canRecheck, canRetry, checkedText, choicesFor, defaultChoices, differs, editStart, entryName, fieldLabel, householdText, keeperPatch, localDataLines, mergeErrors, mergeOpen, mergeStatusText, mergeValueText, outcomeText, stepText, unarchiveFirstNote, type MergeChoice, type MergeEdits } from '@/lib/mergePreview';
import { localToday } from '@kalantar-bahai/activity-ui';
import { mergeKeepPerson } from '@/lib/personActions';
import AppHeader from '../AppHeader';
import PersonChoice from '../PersonChoice';
import { BirthdateFix } from '../people/BirthdateFix';
import PersonFinder from './PersonFinder';
import { BLUE, BTN, INPUT, TAG, TALL_BTN } from './styles';

// Merge two people (Q134). Pick the person to keep and the person to remove in one cluster and see what a merge would
// do (the preview never asks SRP); choose what the person kept ends up with; Merge… and a confirm naming both start it
// (step 2, #331), and the page then follows that merge. Administrators only.

type State =
  | { kind: 'loading' }
  | { kind: 'denied'; message: string }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; clusters: AdminCluster[]; archivingInSrpOn: boolean };

type Preview =
  | { kind: 'none' }
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; preview: MergePreview };

const SECTION = { fontSize: 13, fontWeight: 600, color: '#2d3748', margin: '14px 0 6px' } as const;
const MUTED = { fontSize: 13, color: '#718096' } as const;

function Header() {
  return <AppHeader title="Merge people"><div className="meta">One person entered twice: keep one, remove the other</div></AppHeader>;
}

// One of the two people: a finder until chosen, then the person with Change.
// offerArchived: the Remove side, while archiving in SRP is on (#364): someone archived in SRP can be merged away.
function Side({ label, cluster, person, offerArchived = false, onPick }: {
  label: string; cluster: string; person: AdminPerson | null; offerArchived?: boolean; onPick: (p: AdminPerson | null) => void;
}) {
  return (
    <div className="card" style={{ padding: 12 }}>
      <div style={{ ...SECTION, marginTop: 0 }}>{label}</div>
      {person ? (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ flex: 1, minWidth: 0 }}>
            <PersonChoice name={individualDisplayName(person.individual)} inSrp={person.individual.inSrp} ageCategory={person.ageCategory} address={person.address ?? null} place={person.placePath.join(' › ')} />
          </span>
          <button type="button" style={BTN} onClick={() => onPick(null)}>Change</button>
        </div>
      ) : (
        <PersonFinder cluster={cluster} offerArchived={offerArchived} onPick={onPick} />
      )}
    </div>
  );
}

const CHOICE_LABEL: Record<MergeChoice, string> = { KEEP: 'Kept', REMOVE: 'Removed', BOTH: 'Both', EDIT: 'Other' };

// The box for typing the final value (Other).
function EditBox({ field, value, onChange }: { field: string; value: string; onChange: (v: string) => void }) {
  const label = `${fieldLabel(field)}: the value to keep`;
  if (field === 'sex') {
    return (
      <select aria-label={label} value={value} onChange={e => onChange(e.target.value)} style={INPUT}>
        <option value="FEMALE">Female</option>
        <option value="MALE">Male</option>
      </select>
    );
  }
  if (field === 'devotionalHost') {
    return (
      <select aria-label={label} value={value} onChange={e => onChange(e.target.value)} style={INPUT}>
        <option value="">Not a host</option>
        <option value="HOST">Host</option>
        <option value="CO_HOST">Co-host</option>
      </select>
    );
  }
  if (field === 'phones' || field === 'emails') {
    return <textarea aria-label={label} value={value} onChange={e => onChange(e.target.value)} rows={3} placeholder="One per line" style={{ ...INPUT, resize: 'vertical' }} />;
  }
  return (
    <input type="text" aria-label={label} value={value} onChange={e => onChange(e.target.value)} style={INPUT}
      placeholder={field === 'birthdate' ? 'A birthdate like 1990-04-02, or an age like 36' : undefined}
      inputMode={field === 'birthdate' ? 'numeric' : undefined} />
  );
}

function PreviewView({ preview, choices, edits, errors, onChoose, onEdit, onSwap, onCheckSrp, children }: {
  preview: MergePreview; choices: Record<string, MergeChoice>; edits: MergeEdits; errors: Record<string, string>;
  onChoose: (field: string, c: MergeChoice) => void; onEdit: (field: string, v: string) => void; onSwap: () => void;
  onCheckSrp: () => void;
  children?: React.ReactNode;
}) {
  const { fields, activities, household, localData, byHand, blockers, books, records } = preview;
  // Registration and the Bahá'í ID (#379) sit with the other details: Keep or Remove only.
  const all = [...fields, ...records];
  const different = all.filter(differs);
  // Shown and editable too (owner: "the user should be able to edit the final fields", e.g. a shared wrong address);
  // starts closed, and open while one of them is being typed or has a problem.
  const same = all.filter(f => !differs(f));
  const [openSame, setOpenSame] = useState(false);
  const sameOpen = openSame || same.some(f => choices[f.field] === 'EDIT' || errors[f.field]);
  const row = (f: MergeField) => (
    <div key={f.field} style={{ borderTop: '1px solid #edf2f7', padding: '6px 0' }}>
      <div style={{ fontSize: 13, color: '#4a5568', display: 'flex', gap: 6, alignItems: 'center' }}>
        {fieldLabel(f.field)}{f.sentToSrp && <span style={TAG} title="Sent to SRP">SRP</span>}
      </div>
      {choicesFor(f).map(c => (
        <label key={c} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 14, padding: '6px 0', cursor: 'pointer' }}>
          <input type="radio" name={`merge-${f.field}`} checked={choices[f.field] === c} onChange={() => onChoose(f.field, c)} style={{ marginTop: 3 }} />
          <span style={{ width: 64, flexShrink: 0, ...MUTED }}>{CHOICE_LABEL[c]}</span>
          <span style={{ flex: 1, minWidth: 0, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>
            {c === 'EDIT' ? 'Type the value to keep' : mergeValueText(f.field, c === 'BOTH' ? [...(f.keepValue as string[]), ...(f.removeValue as string[])] : c === 'KEEP' ? f.keepValue : f.removeValue)}
          </span>
          {differs(f) && f.suggested === c && <span style={{ ...MUTED, whiteSpace: 'nowrap' }}>suggested</span>}
        </label>
      ))}
      {choices[f.field] === 'EDIT' && (
        <div style={{ paddingLeft: 21 }}><EditBox field={f.field} value={edits[f.field] ?? ''} onChange={v => onEdit(f.field, v)} /></div>
      )}
      {errors[f.field] && <div role="alert" style={{ color: '#c53030', fontSize: 13, paddingLeft: 21, marginTop: 4 }}>{errors[f.field]}</div>}
      {differs(f) && !choicesFor(f).includes('REMOVE') && (
        <div style={{ display: 'flex', gap: 8, fontSize: 14, padding: '2px 0 2px 21px' }}>
          <span style={{ width: 64, flexShrink: 0, ...MUTED }}>Removed</span>
          <span style={{ flex: 1, minWidth: 0, whiteSpace: 'pre-line', overflowWrap: 'anywhere', color: '#718096' }}>{mergeValueText(f.field, f.removeValue)}</span>
        </div>
      )}
    </div>
  );
  const unarchiveNote = unarchiveFirstNote(preview);
  return (
    <div className="card" style={{ padding: 12 }}>
      {unarchiveNote && (
        <div role="status" style={{ border: '1px solid #bee3f8', background: '#ebf8ff', borderRadius: 6, padding: 10, marginBottom: 8, fontSize: 14 }}>{unarchiveNote}</div>
      )}
      {blockers.length > 0 && (
        <div style={{ border: '1px solid #feb2b2', background: '#fff5f5', borderRadius: 6, padding: 10, marginBottom: 8 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#c53030', marginBottom: 4 }}>These two can&apos;t be merged yet</div>
          {blockers.map(b => (
            <div key={b.code} style={{ fontSize: 13, color: '#2d3748', marginTop: 4 }}>
              {b.message}
              {b.code === 'KEEP_NOT_IN_SRP' && <> <button type="button" style={BTN} onClick={onSwap}>Swap them</button></>}
              {b.code === 'SRP_ACTIVITIES_NOT_CHECKED' && srpCheckFailed(preview) && <> <button type="button" style={BTN} onClick={onCheckSrp}>Try again</button></>}
            </div>
          ))}
          {preview.outOfReach.length > 0 && (
            <div style={{ marginTop: 8 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#2d3748' }}>In SRP, in places this app doesn&apos;t read</div>
              {outOfReachLines(preview.outOfReach).map((lines, i) => (
                <div key={i} style={{ borderTop: '1px solid #fed7d7', padding: '4px 0', marginTop: 4 }}>
                  {lines.map((l, j) => <div key={j} style={{ fontSize: 13, overflowWrap: 'anywhere' }}>{l}</div>)}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {blockers.some(b => b.code === 'SAME_PERSON') ? null : (
        <>
          <div style={{ ...SECTION, marginTop: 0 }}>Details that differ</div>
          {different.length > 0 && <div style={{ ...MUTED, marginBottom: 4 }}>Choose what the person kept ends up with.</div>}
          {different.length === 0 ? <div style={MUTED}>None: their details are the same.</div> : different.map(row)}
          {same.length > 0 && (
            <>
              <button type="button" aria-expanded={sameOpen} onClick={() => setOpenSame(!sameOpen)}
                style={{ ...SECTION, background: 'none', border: 'none', padding: '6px 0', cursor: 'pointer', display: 'flex', gap: 6, alignItems: 'center', minHeight: 44 }}>
                <span className={`cluster-arrow${sameOpen ? ' open' : ''}`}>▶</span>Same in both ({same.length})
              </button>
              {sameOpen && same.map(row)}
            </>
          )}

          <div style={SECTION}>Activities of the person removed</div>
          {activities.length === 0 ? <div style={MUTED}>None.</div> : activities.map((a, i) => (
            <div key={`${a.activity.id}:${a.studyItemTitle ?? ''}:${i}`} style={{ borderTop: '1px solid #edf2f7', padding: '6px 0' }}>
              <div style={{ fontSize: 14, overflowWrap: 'anywhere' }}>{activityEntryText(a)}</div>
              <div style={{ fontSize: 12, color: a.outcome === 'BY_HAND' ? '#c05621' : '#718096' }}>{outcomeText(a.outcome)}</div>
            </div>
          ))}

          <div style={SECTION}>Household</div>
          <div style={{ fontSize: 14 }}>{householdText(household)}</div>

          <div style={SECTION}>Also moves to the person kept</div>
          {localDataLines(localData).map(l => <div key={l} style={{ fontSize: 14 }}>{l}</div>)}

          {books.length > 0 && (
            <>
              <div style={SECTION}>Books and Courses</div>
              <div style={{ fontSize: 14 }}>{booksSummary(books)}</div>
              {bookLines(books).map(b => (
                <div key={b.key} style={{ borderTop: '1px solid #edf2f7', padding: '6px 0', overflowWrap: 'anywhere' }}>
                  <div style={{ fontSize: 14 }}>{b.line}</div>
                  {b.title && <div style={MUTED}>{b.title}</div>}
                  <div style={{ fontSize: 12, color: b.byHand ? '#c05621' : '#718096' }}>{b.outcome}</div>
                </div>
              ))}
            </>
          )}

          {byHand.length > 0 && (
            <>
              <div style={SECTION}>To do by hand in SRP</div>
              {byHand.map((b, i) => (
                <div key={`${b.kind}:${i}`} style={{ fontSize: 14, borderTop: '1px solid #edf2f7', padding: '6px 0', overflowWrap: 'anywhere' }}>
                  {b.message}
                  {b.activity && <div style={{ fontSize: 12, color: '#718096' }}>{entryName(b.activity, b.studyItemTitle)}</div>}
                </div>
              ))}
            </>
          )}
        </>
      )}
      {children}
    </div>
  );
}

// A started merge: who into whom, its status in plain words, and its steps once the worker has planned them.
function MergeView({ merge, onChange, onBack }: { merge: PersonMerge; onChange: (m: PersonMerge) => void; onBack: () => void }) {
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const act = async (action: 'abandon' | 'retry' | 'recheck') => {
    setBusy(true);
    setError('');
    const { data, error: failed } = await adminWrite('/api/admin/merge', 'PATCH', { id: merge.id, action },
      action === 'abandon' ? 'Could not stop the merge' : action === 'retry' ? 'Could not try again' : 'Could not ask SRP to check again');
    setBusy(false);
    setConfirmAbandon(false);
    if (failed) {
      setError(failed);
      // Refused because the merge moved on: show it as it is now.
      const { data: fresh } = await adminRead(`/api/admin/merge?id=${encodeURIComponent(merge.id)}`, 'Could not check the merge');
      if (fresh.merge) onChange(fresh.merge);
      return;
    }
    onChange(data.merge);
  };
  return (
    <div className="card" style={{ padding: 12 }}>
      <div style={{ ...SECTION, marginTop: 0 }}>Merging {merge.removeName} into {merge.keepName}</div>
      <div style={{ fontSize: 14 }}>{mergeStatusText(merge)}</div>
      {canRetry(merge) && merge.code === 'BIRTHDATE_MISMATCH' && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
          <BirthdateFix id={merge.keepId} name={merge.keepName} />
          <BirthdateFix id={merge.removeId} name={merge.removeName} />
        </div>
      )}
      {merge.steps.length > 0 && (
        <div style={{ marginTop: 8 }}>
          {merge.steps.map((st, i) => (
            <div key={`${st.kind}:${i}`} style={{ fontSize: 13, padding: '3px 0', color: st.error ? '#c53030' : '#2d3748' }}>
              {st.done ? '✓' : st.error ? '✗' : '○'} {stepText(st.kind)}{st.error ? `: ${st.error}` : ''}
            </div>
          ))}
        </div>
      )}
      {canRecheck(merge) && (
        <div style={{ border: '1px solid #fbd38d', background: '#fffaf0', borderRadius: 6, padding: 10, marginTop: 10 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#2d3748' }}>To do by hand in SRP</div>
          <div style={{ ...MUTED, marginTop: 2 }}>{checkedText(merge, new Date())}</div>
          {merge.byHandItems.map((b, i) => (
            <div key={`${b.kind}:${i}`} style={{ fontSize: 14, borderTop: '1px solid #feebc8', padding: '6px 0', marginTop: 4, overflowWrap: 'anywhere' }}>
              {byHandLines(b).map((line, j) => <div key={j} style={j ? { fontSize: 12, color: '#718096' } : undefined}>{line}</div>)}
            </div>
          ))}
          <button type="button" disabled={busy} onClick={() => void act('recheck')} style={{ ...TALL_BTN, ...BLUE, marginTop: 8 }}>
            {busy ? 'Asking SRP…' : 'Done — check again'}
          </button>
        </div>
      )}
      {mergeOpen(merge) && <div style={{ ...MUTED, marginTop: 8 }}>This page checks again every 15 seconds.</div>}
      {error && <div role="alert" style={{ color: '#c53030', fontSize: 13, marginTop: 8 }}>{error}</div>}
      {confirmAbandon ? (
        <div style={{ border: '1px solid #feb2b2', background: '#fff5f5', borderRadius: 6, padding: 10, marginTop: 12 }}>
          <div style={{ fontSize: 14, color: '#2d3748' }}>{abandonText(merge)}</div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <button type="button" disabled={busy} onClick={() => void act('abandon')}
              style={{ ...TALL_BTN, background: '#c53030', color: 'white', border: '1px solid #c53030' }}>{busy ? 'Stopping…' : 'Stop the merge'}</button>
            <button type="button" disabled={busy} onClick={() => setConfirmAbandon(false)} style={TALL_BTN}>Cancel</button>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
          {canRetry(merge) && <button type="button" disabled={busy} onClick={() => void act('retry')} style={{ ...TALL_BTN, ...BLUE }}>{busy ? 'Trying again…' : 'Try again'}</button>}
          {canAbandon(merge) && <button type="button" disabled={busy} onClick={() => { setError(''); setConfirmAbandon(true); }} style={TALL_BTN}>Stop this merge…</button>}
          <button type="button" style={TALL_BTN} onClick={onBack}>Back</button>
        </div>
      )}
    </div>
  );
}

// Merges already started, newest first: the open ones, or every one. Each opens its progress view.
function MergesList({ onOpen }: { onOpen: (m: PersonMerge) => void }) {
  const [all, setAll] = useState(false);
  const [merges, setMerges] = useState<PersonMerge[] | null>(null);
  const [error, setError] = useState('');
  const read = async (everyOne: boolean) => {
    const { data, error: failed } = await adminRead(`/api/admin/merge?merges=${everyOne ? 'all' : 'open'}`, 'Could not list the merges');
    setError(failed);
    setMerges(failed ? null : data.merges);
  };
  useEffect(() => {
    adminRead('/api/admin/merge?merges=open', 'Could not list the merges').then(({ data, error: failed }) => {
      setError(failed);
      setMerges(failed ? null : data.merges);
    });
  }, []);
  const toggle = () => { const next = !all; setAll(next); void read(next); };
  if (!error && merges !== null && merges.length === 0 && !all) {
    return <div style={MUTED}>No merges under way. <button type="button" onClick={toggle} style={{ ...BTN, marginLeft: 4 }}>Show finished ones</button></div>;
  }
  return (
    <div className="card" style={{ padding: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <div style={{ ...SECTION, margin: 0 }}>{all ? 'Merges' : 'Merges under way'}</div>
        <button type="button" onClick={toggle} style={BTN}>{all ? 'Only those under way' : 'Show finished ones'}</button>
      </div>
      {error && <div style={{ color: '#c53030', fontSize: 13, marginTop: 6 }}>{error}</div>}
      {merges === null && !error && <div style={{ ...MUTED, marginTop: 6 }}>Loading…</div>}
      {merges?.length === 0 && <div style={{ ...MUTED, marginTop: 6 }}>None yet.</div>}
      {merges?.map(m => (
        <button key={m.id} type="button" onClick={() => onOpen(m)}
          style={{ display: 'block', width: '100%', textAlign: 'left', background: 'white', border: '1px solid #cbd5e0', borderRadius: 6, padding: '8px 10px', marginTop: 6, cursor: 'pointer', minHeight: 44 }}>
          <div style={{ fontSize: 14, color: '#2d3748' }}>{m.removeName} into {m.keepName}</div>
          <div style={{ fontSize: 12, color: '#718096' }}>{mergeStatusText(m)}</div>
        </button>
      ))}
    </div>
  );
}

const POLL_MS = 15_000;
// A check of someone's activities in SRP normally takes seconds.
const SRP_POLL_MS = 5_000;

export default function MergeClient({ keepId = null, removeId = null }: { keepId?: string | null; removeId?: string | null }) {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [cluster, setCluster] = useState('');
  const [keep, setKeep] = useState<AdminPerson | null>(null);
  const [remove, setRemove] = useState<AdminPerson | null>(null);
  const [preview, setPreview] = useState<Preview>({ kind: 'none' });
  const [choices, setChoices] = useState<Record<string, MergeChoice>>({});
  const [edits, setEdits] = useState<MergeEdits>({});
  // The confirm under the preview, the start in flight, and why a start was refused.
  const [confirming, setConfirming] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState('');
  const [merge, setMerge] = useState<PersonMerge | null>(null);
  // Only the latest preview may show, so a slow early answer can't replace a newer one.
  const seq = useRef(0);
  // People whose activities this page has asked SRP about (Q150 C), and the pair shown, for refresh.
  const srpAsked = useRef(new Set<string>());
  const keepRef = useRef<AdminPerson | null>(null);
  const removeRef = useRef<AdminPerson | null>(null);
  useEffect(() => { keepRef.current = keep; removeRef.current = remove; }, [keep, remove]);

  useEffect(() => {
    apiFetch('/api/admin/merge')
      .then(async r => {
        const data = await r.json().catch(() => ({}));
        if (r.status === 403) { setState({ kind: 'denied', message: data.error || 'Access denied' }); return; }
        if (!r.ok || data.error) { setState({ kind: 'error', message: data.error || 'Failed to load.' }); return; }
        const clusters: AdminCluster[] = data.clusters ?? [];
        setState({ kind: 'ready', clusters, archivingInSrpOn: data.archivingInSrpOn === true });
        if (clusters.length === 1) setCluster(clusters[0].name);
      })
      .catch(() => setState({ kind: 'error', message: 'Failed to load. Please refresh.' }));
  }, []);

  // Follow a started merge while it is still going. Reads cluster-notebook's database only, never SRP.
  const mergeId = merge?.id;
  const following = merge ? mergeOpen(merge) : false;
  useEffect(() => {
    if (!mergeId || !following) return;
    const t = setInterval(async () => {
      const { data, error } = await adminRead(`/api/admin/merge?id=${encodeURIComponent(mergeId)}`, 'Could not check the merge');
      if (!error && data.merge) setMerge(data.merge);
    }, POLL_MS);
    return () => clearInterval(t);
  }, [mergeId, following]);

  // Called from the pick handlers, never from an effect.
  const load = async (k: AdminPerson | null, r: AdminPerson | null) => {
    const n = ++seq.current;
    setConfirming(false);
    setStartError('');
    if (!k || !r) { setPreview({ kind: 'none' }); return; }
    setPreview({ kind: 'loading' });
    const { data, error } = await adminRead(`/api/admin/merge?keep=${encodeURIComponent(k.individual.id)}&remove=${encodeURIComponent(r.individual.id)}`, 'Could not show what a merge would do');
    if (n !== seq.current) return;
    if (error) { setPreview({ kind: 'error', message: error }); return; }
    setPreview({ kind: 'ready', preview: data.preview });
    setChoices(defaultChoices([...data.preview.fields, ...data.preview.records]));
    setEdits({});
    // Owner's Q150 C (2026-12-07, via the coordinator): choosing the pair asks SRP once for the removed person's
    // activities, to find any the merge can't move. Not again for the same person on this page, except on Try again.
    if (needsSrpCheck(data.preview) && !srpAsked.current.has(r.individual.id)) {
      srpAsked.current.add(r.individual.id);
      void checkSrp(r.individual.id);
    }
  };

  const checkSrp = async (individualId: string) => {
    const { error } = await adminWrite('/api/admin/merge/check-srp', 'POST', { individualId }, 'Could not ask SRP');
    if (error) setStartError(error);
    else void refresh();
  };

  // The same pair's preview again, keeping what has been chosen and typed. Reads cluster-notebook's database only.
  const refresh = async () => {
    if (!keepRef.current || !removeRef.current) return;
    const n = seq.current;
    const { data, error } = await adminRead(`/api/admin/merge?keep=${encodeURIComponent(keepRef.current.individual.id)}&remove=${encodeURIComponent(removeRef.current.individual.id)}`, 'Could not show what a merge would do');
    if (n !== seq.current || error) return;
    setPreview({ kind: 'ready', preview: data.preview });
    setChoices(prev => ({ ...defaultChoices([...data.preview.fields, ...data.preview.records]), ...prev }));
  };

  // While SRP is being asked about the removed person's activities, read the preview again until it has the answer.
  const srpWaiting = preview.kind === 'ready' && needsSrpCheck(preview.preview) && !srpCheckFailed(preview.preview);
  const refreshRef = useRef(refresh);
  const loadRef = useRef(load);
  useEffect(() => { loadRef.current = load; });
  useEffect(() => { refreshRef.current = refresh; });
  useEffect(() => {
    if (!srpWaiting) return;
    const t = setInterval(() => { void refreshRef.current(); }, SRP_POLL_MS);
    return () => clearInterval(t);
  }, [srpWaiting]);

  const pickKeep = (p: AdminPerson | null) => { setKeep(p); void load(p, remove); };
  // "Merge with…" on a person (Q191): they start as the one to keep, in their cluster; a tap on Swap changes that.
  // From a possible duplicate (#498), the one to remove is filled in too.
  const presetDone = useRef(false);
  const ready = state.kind === 'ready';
  useEffect(() => {
    if (!ready || !keepId || presetDone.current) return;
    presetDone.current = true;
    const person = async (id: string | null) => {
      if (!id) return null;
      const { data } = await adminRead(`/api/admin/person?id=${encodeURIComponent(id)}`, "Couldn't load this person");
      return data?.details ? mergeKeepPerson(data.details) : null;
    };
    void Promise.all([person(keepId), person(removeId)]).then(([preset, other]) => {
      if (!preset) return;
      setCluster(preset.cluster);
      setKeep(preset.person);
      setRemove(other?.person ?? null);
      void loadRef.current(preset.person, other?.person ?? null);
    });
  }, [ready, keepId, removeId]);
  const pickRemove = (p: AdminPerson | null) => { setRemove(p); void load(keep, p); };
  const swap = () => { setKeep(remove); setRemove(keep); void load(remove, keep); };
  const pickCluster = (name: string) => { setCluster(name); setKeep(null); setRemove(null); void load(null, null); };
  const another = () => { setMerge(null); setKeep(null); setRemove(null); void load(null, null); };

  const start = async () => {
    if (preview.kind !== 'ready' || !keep || !remove) return;
    const p = preview.preview;
    setStarting(true);
    setStartError('');
    const { data, error } = await adminWrite('/api/admin/merge', 'POST',
      { keepId: p.keepId, removeId: p.removeId, token: p.token, keeper: keeperPatch(p.fields, choices, edits),
        keeperRecords: keeperRecords(p.records, choices) }, 'Could not start the merge');
    setStarting(false);
    setConfirming(false);
    if (error) {
      setStartError(error);
      // Something changed since the preview: show it again as it is now.
      if (data.code === 'STALE') void load(keep, remove).then(() => setStartError(error));
      return;
    }
    setMerge(data.merge);
  };

  if (state.kind === 'loading') return <div className="loading-state">Loading...</div>;
  if (state.kind !== 'ready') {
    return (
      <>
        <Header />
        <div className="picker-container"><p style={{ color: state.kind === 'error' ? '#c53030' : undefined }}>{state.message}</p></div>
      </>
    );
  }

  const keepName = keep ? individualDisplayName(keep.individual) : '';
  const removeName = remove ? individualDisplayName(remove.individual) : '';
  const removeInSrp = remove?.individual.inSrp === true;
  const fieldErrors = preview.kind === 'ready'
    ? mergeErrors(preview.preview.fields, choices, edits, { inSrp: keep?.individual.inSrp === true, today: localToday(new Date()) })
    : {};
  const hasErrors = Object.keys(fieldErrors).length > 0;
  // Picking Other starts the box from the value chosen so far.
  const choose = (field: string, c: MergeChoice) => {
    if (preview.kind !== 'ready') return;
    const f = preview.preview.fields.find(x => x.field === field);
    if (c === 'EDIT' && f && edits[field] === undefined) setEdits(prev => ({ ...prev, [field]: editStart(f, choices[field] ?? 'KEEP') }));
    setChoices(prev => ({ ...prev, [field]: c }));
    setConfirming(false);
  };
  return (
    <>
    <Header />
    <div className="picker-container" style={{ paddingBottom: 40 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {merge ? <MergeView merge={merge} onChange={setMerge} onBack={another} /> : (
          <>
            <MergesList onOpen={setMerge} />
            {state.clusters.length > 1 && (
              <select aria-label="Cluster" value={cluster} onChange={e => pickCluster(e.target.value)} style={INPUT}>
                <option value="">Choose a cluster…</option>
                {state.clusters.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
              </select>
            )}
            {cluster && (
              <>
                <Side key={`keep:${cluster}`} label="Keep" cluster={cluster} person={keep} onPick={pickKeep} />
                <Side key={`remove:${cluster}`} label="Remove" cluster={cluster} person={remove} offerArchived={state.archivingInSrpOn} onPick={pickRemove} />
                {keep && remove && (
                  <div><button type="button" style={BTN} onClick={swap}>Swap keep and remove</button></div>
                )}
                {preview.kind === 'loading' && <div style={MUTED}>Working out what a merge would do…</div>}
                {preview.kind === 'error' && <div style={{ color: '#c53030', fontSize: 13 }}>{preview.message}</div>}
                {preview.kind === 'ready' && (
                  <PreviewView preview={preview.preview} choices={choices} edits={edits} errors={fieldErrors} onSwap={swap} onChoose={choose}
                    onCheckSrp={() => { if (remove) void checkSrp(remove.individual.id); }}
                    onEdit={(field, v) => { setEdits(prev => ({ ...prev, [field]: v })); setConfirming(false); }}>
                    {startError && <div role="alert" style={{ color: '#c53030', fontSize: 13, marginTop: 12 }}>{startError}</div>}
                    {preview.preview.blockers.length === 0 && (confirming ? (
                      <div style={{ border: '1px solid #feb2b2', background: '#fff5f5', borderRadius: 6, padding: 10, marginTop: 14 }}>
                        <div style={{ fontSize: 14, color: '#2d3748' }}>
                          Merge <b>{removeName}</b> into <b>{keepName}</b>? {removeName} will be removed{removeInSrp ? ', here and in SRP' : ''}.
                          This cannot be undone.
                        </div>
                        <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                          <button type="button" disabled={starting} onClick={() => void start()}
                            style={{ ...TALL_BTN, background: '#c53030', color: 'white', border: '1px solid #c53030' }}>
                            {starting ? 'Starting…' : 'Merge'}
                          </button>
                          <button type="button" disabled={starting} onClick={() => setConfirming(false)} style={TALL_BTN}>Cancel</button>
                        </div>
                      </div>
                    ) : (
                      <div style={{ marginTop: 14 }}>
                        <button type="button" disabled={hasErrors} onClick={() => { setStartError(''); setConfirming(true); }}
                          style={{ ...TALL_BTN, ...BLUE, ...(hasErrors ? { opacity: 0.5, cursor: 'default' } : {}) }}>Merge…</button>
                        {hasErrors && <div style={{ ...MUTED, marginTop: 6 }}>Fix the details above first.</div>}
                      </div>
                    ))}
                  </PreviewView>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
    </>
  );
}
