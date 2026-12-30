'use client';

import { useState, useEffect } from 'react';
import AppHeader from '../AppHeader';
import ClusterCards from './ClusterCards';
import { apiFetch } from '@/lib/apiClient';
import { srpSearchesText } from '@/lib/admin';
import type { SrpSearchBudget } from '@/lib/clusterNotebook';

interface AdminCluster { id: string; name: string }

type State =
  | { kind: 'loading' }
  | { kind: 'denied' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; clusters: AdminCluster[]; me: { id: string } | null; canMerge: boolean; srpSearches: SrpSearchBudget | null };

const TITLE = 'My Nuclei – Admin';

// The app's one header. Merge people (Administrators only, #329) is this page's own, under the bar.
const goMerge = () => { window.location.href = '/admin/merge'; };
function Header({ sub }: { sub?: string }) {
  return <AppHeader title={TITLE} page="admin">{sub && <div className="meta">{sub}</div>}</AppHeader>;
}

export default function AdminClient() {
  const [state, setState] = useState<State>({ kind: 'loading' });
  // Open clusters, by name. Like the home page: one cluster is always open (no twisty); with several, each opens on
  // its own and starts closed. A closed cluster's cards unmount, which clears any picked person or open form.
  const [openClusters, setOpenClusters] = useState<Set<string>>(new Set());

  useEffect(() => {
    apiFetch('/api/admin/clusters')
      .then(async r => {
        if (r.status === 403) { setState({ kind: 'denied' }); return; }
        const data = await r.json();
        if (!r.ok || data.error) { setState({ kind: 'error', message: data.error || 'Failed to load.' }); return; }
        const clusters: AdminCluster[] = data.clusters;
        if (clusters.length === 0) { setState({ kind: 'denied' }); return; }
        // me is null when cluster-notebook couldn't say who the caller is; the Roles card then can't spot their own row.
        setState({ kind: 'ready', clusters, me: data.me ?? null, canMerge: data.canMergePeople === true, srpSearches: data.srpSearches ?? null });
      })
      .catch(() => setState({ kind: 'error', message: 'Failed to load. Please refresh.' }));
  }, []);

  const toggle = (name: string) =>
    setOpenClusters(prev => { const s = new Set(prev); if (s.has(name)) s.delete(name); else s.add(name); return s; });

  if (state.kind === 'loading') return <div className="loading-state">Loading...</div>;

  if (state.kind === 'denied') {
    return (
      <>
        <Header />
        <div className="picker-container"><p>Access denied</p></div>
      </>
    );
  }

  if (state.kind === 'error') {
    return (
      <>
        <Header />
        <div className="picker-container"><p style={{ color: '#c53030' }}>{state.message}</p></div>
      </>
    );
  }

  const single = state.clusters.length === 1;
  const searches = srpSearchesText(state.srpSearches);
  return (
    <>
    <Header sub="Roles, items and hidden people" />
    <div className="picker-container" style={{ paddingBottom: 40 }}>
      {state.canMerge && (
        <button type="button" onClick={goMerge}
          style={{ minHeight: 44, padding: '0 14px', marginBottom: 12, borderRadius: 6, border: '1px solid #bee3f8', background: '#ebf4ff', color: '#2b6cb0', fontWeight: 600, fontSize: 14, cursor: 'pointer' }}>Merge people</button>
      )}
      {searches && <div className="meta" style={{ fontSize: 13, color: '#4a5568', marginBottom: 12 }}>{searches}</div>}
      {state.clusters.map(c => {
        const isOpen = single || openClusters.has(c.name);
        return (
          <div key={c.id}>
            <div className="cluster-header" onClick={single ? undefined : () => toggle(c.name)}
              style={single ? { cursor: 'default' } : undefined}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {!single && <span className={`cluster-arrow${isOpen ? ' open' : ''}`}>▶</span>}
                <span className="cluster-name">{c.name}</span>
              </div>
            </div>
            {isOpen && (
              <div className="cluster-rows open" style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 6, marginBottom: 16 }}>
                {/* Merging is for Administrators only, so it says who is one. */}
                <ClusterCards key={c.name} cluster={c.name} me={state.me} isAdministrator={state.canMerge} />
              </div>
            )}
          </div>
        );
      })}
    </div>
    </>
  );
}
