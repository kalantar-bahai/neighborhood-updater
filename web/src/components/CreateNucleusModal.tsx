'use client';

import { useEffect, useRef, useState } from 'react';
import type { LocalityOption } from '@/lib/clusterNotebook';
import { createPayload, findNameClash, type NewNucleusType } from '@/lib/srp';
import { canCreateNucleus, createPlace, formLocality, newNucleusTypes, presetLocalityId, type CreatePreset } from '@/lib/createPreset';
import { apiFetch, readJsonStrict, sendJson } from '@/lib/apiClient';
import { Modal } from '@kalantar-bahai/activity-ui';

// A part the "+ Add" already filled in: shown, not editable.
const FIXED: React.CSSProperties = { padding: '6px 0', fontSize: 14, color: '#2d3748', fontWeight: 600 };

interface Props {
  clusterNames: string[];
  onClose: () => void;
  // notice: set when the nucleus was created but something after that did not save.
  onCreated: (name: string, notice?: string) => void;
  // From a "+ Add" on a cluster, locality or parent: those parts are filled in and shown fixed (owner, 2026-11-27).
  preset?: CreatePreset;
}

// Only what createNucleus needs: name, cluster, a required locality and Create in SRP.
// Everything else -- population, activities, narrative, worker roles like
// Contact/Promoting/Helping/Accompanying/ABm Assistant -- can't be set until the
// nucleus exists in cluster-notebook anyway (those all query/mutate by nucleus
// name), so there's no point collecting them here. Once this succeeds we hand off
// to the normal DetailView for the newly created nucleus, where all of that works
// immediately, 2026-09-14.
export default function CreateNucleusModal({ clusterNames, onClose, onCreated, preset }: Props) {
  const [nucleus, setNucleus] = useState('');
  const [cluster, setCluster] = useState(preset?.cluster ?? '');
  // The chosen Locality's id: names may repeat across localities.
  const [localityId, setLocalityId] = useState(preset?.localityId ?? '');
  const [localities, setLocalities] = useState<LocalityOption[]>([]);
  const [loadingLocalities, setLoadingLocalities] = useState(!!preset);
  const [localityError, setLocalityError] = useState('');
  const [createInSrp, setCreateInSrp] = useState(false);
  // Neighborhood by default; a Network or Population is never created in SRP and needs no locality (owner, #197).
  const [nucleusType, setNucleusType] = useState<NewNucleusType>('Neighborhood');
  const neighborhood = nucleusType === 'Neighborhood';
  const latestCluster = useRef('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const selectedLocality = localities.find(l => l.id === localityId);
  // A preset that knows the locality's id shows it at once; the list loads behind it (#179).
  const { name: locality, fixed: localityFixed } = formLocality(preset, localities, localityId);
  const clash = findNameClash(nucleus, selectedLocality);
  const namesChecked = !loadingLocalities && !localityError;
  const canCreate = canCreateNucleus({ name: nucleus, cluster, locality, creating, createInSrp, clash, namesChecked, nucleusType });
  // A Network or Population sits where its "+ Add" was: the preset locality (a locality bar, or a parent's), else the
  // cluster; an Area likewise (Q202). Neither is placed by choosing a locality here (createPlace).
  const place = createPlace({ nucleusType, localityFixed, locality, localityId });
  const placeHere = neighborhood || localityFixed;

  async function handleClusterChange(next: string) {
    setCluster(next);
    setLocalityId('');
    setLocalities([]);
    setCreateInSrp(false);
    setLocalityError('');
    latestCluster.current = next;
    if (!next) {
      setLoadingLocalities(false);
      return;
    }
    setLoadingLocalities(true);
    await loadLocalities(next);
  }

  // The cluster's localities; with a preset locality, that one chosen (when its name picks exactly one).
  async function loadLocalities(next: string, presetLocality?: string) {
    try {
      const res = await apiFetch(`/api/locations?cluster=${encodeURIComponent(next)}`);
      const data = await readJsonStrict(res, 'Could not load localities');
      if (latestCluster.current !== next) return; // cluster changed again; stale response
      const list: LocalityOption[] = data.localities ?? [];
      setLocalities(list);
      if (presetLocality && !preset?.localityId) setLocalityId(presetLocalityId(list, presetLocality));
    } catch (e: unknown) {
      if (latestCluster.current !== next) return;
      setLocalityError(e instanceof Error ? e.message : String(e));
    }
    setLoadingLocalities(false);
  }

  // A preset cluster: load its localities straight away.
  useEffect(() => {
    if (!preset) return;
    latestCluster.current = preset.cluster;
    void loadLocalities(preset.cluster, preset.locality);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for the preset the form opened with
  }, []);


  async function handleCreate() {
    if (!canCreate) return;
    setCreating(true);
    setError('');
    try {
      const res = await sendJson('/api/nucleus', 'PUT', { formData: createPayload({
        name: nucleus, cluster, ...place,
        createInSrp: neighborhood && createInSrp, parentId: preset?.parentId, nucleusType,
      }) });
      const data = await readJsonStrict(res, 'Create failed');
      onCreated(nucleus.trim(), data.notice ?? undefined);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
      setCreating(false);
    }
  }

  return (
    <Modal
      onBackdropClick={onClose}
      onEscape={onClose}
      // A name typed in: Escape or a backdrop click asks first (shared Modal behaviour).
      dirty={nucleus.trim() !== ''}
      role="dialog" aria-modal="true" aria-label={preset?.parent ? `New Child ${nucleusType}` : `New ${nucleusType}`}
      style={{ background: 'white', borderRadius: 12, padding: '20px 24px', maxWidth: 420, width: '100%' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div style={{ fontWeight: 700, fontSize: 15, color: '#2d3748' }}>{preset?.parent ? `New Child ${nucleusType}` : `New ${nucleusType}`}</div>
        <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#718096', lineHeight: 1, padding: 0 }}>×</button>
      </div>

      <div className="field" style={{ marginBottom: 12 }}>
        <label>Nucleus Name</label>
        <input
          type="text"
          value={nucleus}
          onChange={e => setNucleus(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') void handleCreate(); }}
          autoFocus
          style={{ width: '100%', padding: '6px 10px', border: '1px solid #e2e8f0', borderRadius: 6, fontSize: 14, boxSizing: 'border-box' }}
        />
      </div>

      {locality && clash && (
        <div style={{ color: '#b7791f', fontSize: 13, marginBottom: 12 }}>
          ⚠ &quot;{clash}&quot; already exists in {locality}
        </div>
      )}

      <div className="field" style={{ marginBottom: 12 }}>
        <label htmlFor="new-nucleus-type">Type</label>
        <select id="new-nucleus-type" value={nucleusType}
          onChange={e => { setNucleusType(e.target.value as NewNucleusType); setCreateInSrp(false); }}
          style={{ width: '100%', padding: '6px 10px', border: '1px solid #e2e8f0', borderRadius: 6, fontSize: 14, boxSizing: 'border-box', background: 'white' }}>
          {newNucleusTypes(preset).map(t => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>

      {preset?.parent && (
        <div className="field" style={{ marginBottom: 12 }}>
          <label>Parent Nucleus</label>
          <div style={FIXED}>{preset.parent}</div>
        </div>
      )}

      <div className="field" style={{ marginBottom: 12 }}>
        <label>Cluster</label>
        {preset ? <div style={FIXED}>{cluster}</div> : <select
          value={cluster}
          onChange={e => void handleClusterChange(e.target.value)}
          style={{ width: '100%', padding: '6px 10px', border: '1px solid #e2e8f0', borderRadius: 6, fontSize: 14, boxSizing: 'border-box', background: 'white' }}
        >
          <option value="">Select a cluster…</option>
          {clusterNames.map(c => <option key={c} value={c}>{c}</option>)}
        </select>}
      </div>

      {placeHere && <div className="field" style={{ marginBottom: 12 }}>
        <label>Locality</label>
        {localityFixed ? <div style={FIXED}>{locality}</div> : <select
          value={localityId}
          disabled={loadingLocalities || !cluster}
          onChange={e => { setLocalityId(e.target.value); if (!e.target.value) setCreateInSrp(false); }}
          style={{ width: '100%', padding: '6px 10px', border: '1px solid #e2e8f0', borderRadius: 6, fontSize: 14, boxSizing: 'border-box', background: 'white' }}
        >
          {loadingLocalities ? (
            <option value="">(loading…)</option>
          ) : (
            <>
              <option value="">Select a locality…</option>
              {localities.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
            </>
          )}
        </select>}
        {cluster && !loadingLocalities && !localityError && !locality && (
          <div style={{ fontSize: 12, color: '#718096', marginTop: 4 }}>Choose a locality for this neighborhood.</div>
        )}
        {localityError && <div style={{ color: '#e53e3e', fontSize: 13, marginTop: 4 }}>{localityError}</div>}
      </div>}

      {!neighborhood ? (
        <div style={{ fontSize: 12, color: '#718096', marginBottom: 16 }}>Only a Neighborhood can be created in SRP.</div>
      ) : <div style={{ marginBottom: 16 }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, color: locality ? '#2d3748' : '#a0aec0' }}>
          <input
            type="checkbox"
            checked={createInSrp}
            disabled={!locality}
            onChange={e => setCreateInSrp(e.target.checked)}
          />
          Create in SRP
        </label>
        {!locality && <div style={{ fontSize: 12, color: '#718096', marginTop: 2 }}>Choose a locality to create this in SRP</div>}
        {createInSrp && loadingLocalities && <div style={{ fontSize: 12, color: '#718096', marginTop: 2 }}>Checking the names already in this locality…</div>}
      </div>}

      {error && <div style={{ color: '#e53e3e', fontSize: 13, marginBottom: 12 }}>{error}</div>}

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <button
          onClick={onClose}
          style={{ fontSize: 13, color: '#718096', background: 'none', border: '1px solid #cbd5e0', borderRadius: 6, padding: '6px 14px', cursor: 'pointer' }}
        >
          Cancel
        </button>
        <button
          onClick={handleCreate}
          disabled={!canCreate}
          style={{ fontSize: 13, fontWeight: 600, color: 'white', background: canCreate ? '#2b6cb0' : '#a0aec0', border: 'none', borderRadius: 6, padding: '6px 14px', cursor: canCreate ? 'pointer' : 'default' }}
        >
          {creating ? 'Creating…' : 'Create'}
        </button>
      </div>
    </Modal>
  );
}
