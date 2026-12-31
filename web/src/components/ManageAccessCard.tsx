'use client';

import { PersonName } from './PersonName';
import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { RoleGrant } from '@/lib/clusterNotebook';
import type { Worker } from '@/types';
import { createSaveGate, isSearchPending } from '@/lib/saveGate';
import { apiFetch, readJsonStrict, sendJson } from '@/lib/apiClient';
import { AddPersonDialog, useAddCluster, type Picked } from './people/AddPersonButton';
import { useDebouncedSearch } from './useDebouncedSearch';
import PersonChoice, { type ChoiceFields } from './PersonChoice';
import { roleLabel } from '@kalantar-bahai/activity-ui';
import InviteStep, { firstNameOf, useInviteStep } from './access/InviteStep';

interface Props {
  nucleus: string;
  // The nucleus's cluster, for the invite step after Add (#673).
  cluster?: string;
}


interface Entry {
  id: string;
  name: string;
  inSrp: boolean; // the SRP dot (#379)
  role: string;
}

const IcoTrash = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/>
  </svg>
);

function iconBtn(onClick: () => void, title: string, color: string, children: React.ReactNode, disabled = false) {
  return (
    <button onClick={onClick} title={title} disabled={disabled} style={{ background: 'none', border: 'none', cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.4 : 1, color, padding: '2px 4px', display: 'inline-flex', alignItems: 'center' }}>
      {children}
    </button>
  );
}

export default function ManageAccessCard({ nucleus, cluster = '' }: Props) {
  // The invite step after Add (#673, Q314): only for a role that grants access, to someone not yet invited.
  const invite = useInviteStep();
  // roleOptions: every role the viewer may give here (#673, Q314: none left out; a role given here shows on the
  // Overview and Identity cards too, the same write) -- both the set of
  // roles a new entry's dropdown offers, and the set of /api/workers GETs used
  // to build the flat (name, role) table below (one call per role, in parallel;
  // cluster-notebook has no single "everyone's role here" query).
  const [roleOptions, setRoleOptions] = useState<string[] | null>(null);
  const [entries, setEntries] = useState<Entry[] | null>(null);
  // loadError: the initial fetches have nothing else to show if they fail, so
  // this legitimately replaces the whole card. actionError: a failed add/remove
  // must NOT hide the table (and its own retry affordances) -- renders inline
  // instead (same split as the bug fixed in this card's first version).
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [newRole, setNewRole] = useState('');
  const [input, setInput] = useState('');
  const [suggestions, setSuggestions] = useState<(Worker & ChoiceFields)[]>([]);
  const [highlighted, setHighlighted] = useState(0);
  const [searching, setSearching] = useState(false);
  // The trimmed query whose search has finished (success or failure); null after
  // any keystroke. Enter/Add are ignored until it matches the input.
  const [settledQuery, setSettledQuery] = useState<string | null>(null);
  // Every save posts the full role list, so only one may be in flight; the gate
  // (a plain object, not rendered) also rejects a second click in the same tick. It is released in an
  // effect once `saving` is false, i.e. after the new list has been committed,
  // so the next save is never built from the pre-save list.
  const [gate] = useState(createSaveGate);
  useEffect(() => {
    if (!saving) gate.release();
  }, [saving, gate]);
  const inputRef = useRef<HTMLInputElement>(null);
  // Suggestions render through a portal into document.body, positioned from
  // the input's own bounding rect -- DetailView's `.card` sets `overflow:
  // hidden` (to clip the header's rounded corners), which would otherwise
  // clip an absolutely-positioned dropdown nested inside it. Same fix as
  // InfoTip's popover elsewhere in this app, same reason.
  const [dropdownPos, setDropdownPos] = useState<{ top: number; left: number; width: number } | null>(null);

  useEffect(() => {
    apiFetch(`/api/roles?nucleus=${encodeURIComponent(nucleus)}`)
      .then(r => r.json())
      .then(async (data: { error?: string; roles?: RoleGrant[] }) => {
        if (data.error) { setLoadError(data.error); return; }
        const options = (data.roles ?? []).map(r => r.role);
        setRoleOptions(options);
        setNewRole(options[0] ?? '');

        if (options.length === 0) { setEntries([]); return; }
        const results = await Promise.all(options.map(async role => {
          const res = await apiFetch(`/api/workers?nucleus=${encodeURIComponent(nucleus)}&type=${encodeURIComponent(role)}`);
          const workersData = await readJsonStrict(res, `Failed to load current ${role}s`);
          return (workersData.workers as Worker[]).map(w => ({ id: w.id, name: w.name, inSrp: w.inSrp, role }));
        }));
        setEntries(results.flat());
      })
      .catch((e: unknown) => setLoadError(e instanceof Error ? e.message : 'Failed to load access roles.'));
  }, [nucleus]);

  // Positions the portal-rendered dropdown from the input's current rect --
  // called directly at each point suggestions/searching changes (matching
  // WorkerListModal's own convention: "a useEffect body should react to
  // committed state, not synchronously set more state on every render"),
  // not derived via a separate effect.
  function positionDropdown() {
    const rect = inputRef.current?.getBoundingClientRect();
    if (!rect) return;
    setDropdownPos({ top: rect.bottom + 4, left: rect.left, width: rect.width });
  }

  useDebouncedSearch<Worker & ChoiceFields>(input, nucleus, {
    start: () => { setSearching(true); positionDropdown(); },
    found: people => { setSuggestions(people); setHighlighted(0); },
    failed: setActionError,
    settled: query => { setSearching(false); setSettledQuery(query); },
  });

  function handleInputChange(value: string) {
    setInput(value);
    setSuggestions([]);
    setSettledQuery(null);
    if (!value.trim()) { setSearching(false); setDropdownPos(null); }
  }

  useEffect(() => {
    if (!dropdownPos) return;
    const close = () => setDropdownPos(null);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [dropdownPos]);

  function idsForRole(role: string): string[] {
    return (entries ?? []).filter(e => e.role === role).map(e => e.id);
  }

  // Caller must hold the gate; it is released here when the save settles.
  // True when it saved.
  async function runSave(role: string, personIds: string[]): Promise<boolean> {
    setSaving(true);
    setActionError(null);
    try {
      const res = await sendJson('/api/workers', 'POST', { nucleus, type: role, personIds });
      const data = await readJsonStrict(res, 'Save failed');
      const updated = (data.workers as Worker[]).map(w => ({ id: w.id, name: w.name, inSrp: w.inSrp, role }));
      setEntries(prev => [...(prev ?? []).filter(e => e.role !== role), ...updated]);
      return true;
    } catch (e: unknown) {
      setActionError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setSaving(false);
    }
  }

  function addPerson(worker: Worker) {
    if (!gate.tryAcquire()) return;
    setInput('');
    setSuggestions([]);
    setDropdownPos(null);
    void (async () => {
      if (await runSave(newRole, [...idsForRole(newRole), worker.id])) invite.offer({ id: worker.id, firstName: firstNameOf(worker.name) }, newRole, { nucleus });
    })();
  }

  // Someone not found (Q195): the one Add person form, with what was typed and this nucleus; then given the role. If
  // that save fails they stay picked (their name in the box, them the one suggestion), so a retry never adds them twice.
  const addCluster = useAddCluster({ nucleus });
  const [adding, setAdding] = useState<string | null>(null);
  async function addPicked(p: Picked) {
    setAdding(null);
    if (!gate.tryAcquire()) return;
    setInput('');
    setSuggestions([]);
    setDropdownPos(null);
    if (!(await runSave(newRole, [...idsForRole(newRole), p.id]))) {
      setInput(p.name);
      setSuggestions([{ id: p.id, name: p.name, inSrp: p.inSrp } as Worker]);
      setHighlighted(0);
      return;
    }
    invite.offer({ id: p.id, firstName: firstNameOf(p.name) }, newRole, { nucleus });
  }


  // Shared by Enter and the "Add" button -- both must prefer a matched
  // suggestion over creating a new Individual, so clicking "Add" after typing
  // an existing person's name (without pressing Enter or clicking the
  // suggestion) doesn't silently create a duplicate.
  function commitInput() {
    // Suggestions are cleared on each keystroke; until this input's search has
    // returned, "no suggestions" means "unknown", not "nobody by that name".
    if (saving || isSearchPending(input, settledQuery)) return;
    if (suggestions.length > 0) {
      addPerson(suggestions[highlighted]);
    } else if (input.trim() && addCluster) {
      // Never creates anyone: on a name nobody matches it opens the form.
      setAdding(input.trim());
    }
  }

  function handleInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitInput();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (suggestions.length > 0) setHighlighted(h => (h + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (suggestions.length > 0) setHighlighted(h => (h - 1 + suggestions.length) % suggestions.length);
    }
  }

  function removeEntry(entry: Entry) {
    if (!gate.tryAcquire()) return;
    void runSave(entry.role, idsForRole(entry.role).filter(id => id !== entry.id));
  }

  if (loadError) return <div style={{ fontSize: 13, color: '#e53e3e', padding: '8px 0' }}>{loadError}</div>;
  if (!roleOptions || !entries) return <div style={{ fontSize: 13, color: '#718096', padding: '8px 0' }}>Loading access...</div>;
  if (roleOptions.length === 0) return <div style={{ fontSize: 13, color: '#718096', padding: '8px 0' }}>No roles available to assign here.</div>;

  return (
    <div>
      {entries.length === 0 ? (
        <div style={{ fontSize: 13, color: '#718096', marginBottom: 12 }}>No access entries yet.</div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, marginBottom: 12 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                <th style={{ width: 32 }}></th>
                <th style={{ textAlign: 'left', padding: '4px 8px', fontWeight: 600, color: '#4a5568' }}>Name</th>
                <th style={{ textAlign: 'left', padding: '4px 8px', fontWeight: 600, color: '#4a5568' }}>Role</th>
              </tr>
            </thead>
            <tbody>
              {entries.map(entry => (
                <tr key={`${entry.role}-${entry.id}`} style={{ borderBottom: '1px solid #f7fafc' }}>
                  <td style={{ padding: '4px 8px' }}>
                    {iconBtn(() => removeEntry(entry), 'Remove', '#e53e3e', <IcoTrash />, saving)}
                  </td>
                  <td style={{ padding: '4px 8px' }}><PersonName name={entry.name} inSrp={entry.inSrp} /></td>
                  <td style={{ padding: '4px 8px', color: '#718096' }}>{roleLabel(entry.role).label}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'flex-end', position: 'relative' }}>
        <div className="field" style={{ flex: '1 1 180px', margin: 0 }}>
          <label style={{ fontSize: 12 }}>Name</label>
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={e => handleInputChange(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Search or type a new name..."
            disabled={saving}
            style={{ fontSize: 13 }}
          />
          {dropdownPos && createPortal(
            <div style={{ position: 'fixed', top: dropdownPos.top, left: dropdownPos.left, width: dropdownPos.width, background: 'white', border: '1px solid #e2e8f0', borderRadius: 6, maxHeight: 180, overflowY: 'auto', zIndex: 200, boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
              {searching && suggestions.length === 0 && (
                <div style={{ padding: '8px 10px', fontSize: 13, color: '#a0aec0' }}>Searching...</div>
              )}
              {suggestions.map((s, i) => (
                <div
                  key={s.id}
                  onClick={() => addPerson(s)}
                  onMouseEnter={() => setHighlighted(i)}
                  style={{ padding: '8px 10px', fontSize: 14, cursor: 'pointer', background: i === highlighted ? '#ebf8ff' : 'white', minWidth: 0 }}
                >
                  <PersonChoice name={s.name} inSrp={s.inSrp} ageCategory={s.ageCategory ?? null} address={s.address ?? null} place={s.place ?? null} />
                </div>
              ))}
            </div>,
            document.body
          )}
        </div>
        <div className="field" style={{ flex: '0 1 160px', margin: 0 }}>
          <label style={{ fontSize: 12 }}>Role</label>
          <select value={newRole} onChange={e => setNewRole(e.target.value)} disabled={saving} style={{ fontSize: 13 }}>
            {roleOptions.map(r => <option key={r} value={r}>{roleLabel(r).label}</option>)}
          </select>
        </div>
        <button
          onClick={commitInput}
          disabled={saving || !input.trim() || isSearchPending(input, settledQuery)}
          style={{ fontSize: 13, color: 'white', background: '#3182ce', border: 'none', borderRadius: 6, padding: '7px 14px', cursor: saving || !input.trim() || isSearchPending(input, settledQuery) ? 'not-allowed' : 'pointer', opacity: saving || !input.trim() || isSearchPending(input, settledQuery) ? 0.5 : 1, alignSelf: 'flex-end', marginBottom: 1 }}
        >
          Add
        </button>
      </div>
      {addCluster && input.trim() && !saving && !isSearchPending(input, settledQuery) && suggestions.every(x => x.name.toLowerCase() !== input.trim().toLowerCase()) && (
        <button type="button" onClick={() => setAdding(input.trim())}
          style={{ background: 'none', border: 'none', padding: '6px 2px', cursor: 'pointer', fontSize: 14, color: '#3182ce', minHeight: 44 }}>
          Add “{input.trim()}”…
        </button>
      )}
      {adding !== null && addCluster && (
        <AddPersonDialog scope={addCluster} name={adding} nucleus={nucleus} onClose={() => setAdding(null)} onPicked={p => void addPicked(p)} />
      )}
      {actionError && <div style={{ fontSize: 13, color: '#e53e3e', marginTop: 6 }}>{actionError}</div>}
      {invite.step && cluster && <InviteStep key={invite.step.key} cluster={cluster} step={invite.step} />}
    </div>
  );
}
