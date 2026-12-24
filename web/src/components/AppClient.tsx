'use client';

import { useState, useEffect, useRef } from 'react';
import { InitialData, NucleusDetail, NucleusSummary } from '@/types';
import { parentOptions } from '@/lib/nucleusIdentity';
import { addressTarget, nucleusFromUrl, nucleusHref, pageFromSearch, pageUp, parsePage, placeHref, placeIdFromSearch, placePageFromSearch, placeShowFromSearch, SHOW_ALL, type PlaceShow, viewKey, type Shown } from '@/lib/nucleusUrl';
import { effectivePermissions, reloadOutcome } from '@/lib/srp';
import { opensOneNucleus } from '@/lib/homePlaces';
import { readViewState, writeViewState } from '@/lib/viewState';
import Picker from './Picker';
import DetailView from './DetailView';
import PlaceView from './PlaceView';
import AppHeader from './AppHeader';
import type { PlaceData } from '@/lib/place';
import SpaceView from './SpaceView';
import ActivityListView from './ActivityListView';
import ActivityView from './ActivityView';
import CreateNucleusModal from './CreateNucleusModal';
import type { AddChild } from './NucleusGroup';
import { childPreset, type CreatePreset } from '@/lib/createPreset';
import { NO_ACCESS, deviceStore, normName as norm, readScope } from '@/lib/parentScope';
import { HeaderProvider } from './AppHeader';
import { apiFetch } from '@/lib/apiClient';
import type { ActivityChange } from '@/lib/clusterNotebook';
import { linkCreateTarget, linkEntryFromSearch, returnHref, type LinkEntry } from '@/lib/returnTo';
import CreateFromLink from './CreateFromLink';

// Marks a history entry we pushed (kept in history.state, which Next merges its own keys into), so returning to it
// by browser Back or Forward still knows the in-app Back can step back rather than replace.
const PUSHED = 'nucleusAssistantPushed';

export default function AppClient() {
  const [initialData, setInitialData] = useState<InitialData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<NucleusDetail | null>(null);
  const [selectedNucleus, setSelectedNucleus] = useState<string | null>(null);
  // A page of the selected nucleus shown in place of its page, as a Page key (nucleusUrl): a participation space
  // (/?nucleus=<id>&space=<id>) or its activities (#257). The nucleus page stays mounted underneath, hidden, so coming
  // back finds it as it was: the edits autosaved since it loaded, its open cards and its scroll (final review 2026-11-27).
  const [selectedPage, setSelectedPage] = useState<string | null>(null);
  // Opened by another app's link (#570): new=1, returnTo and places, read once from the first address, with the page it
  // opened on. Cleared once that page or its new activity's steps are left without a returnTo.
  const [link, setLink] = useState<(LinkEntry & { search: string; page: string | null }) | null>(() => {
    if (typeof window === 'undefined') return null;
    const search = window.location.search;
    const entry = linkEntryFromSearch(search);
    if (!entry.create && !entry.returnTo) return null;
    return { ...entry, search, page: placeIdFromSearch(search) ? placePageFromSearch(search) : pageFromSearch(search) };
  });
  // A locality's or cluster's page (#493): the place's id, then its data once loaded, or why it couldn't be.
  const [selectedPlace, setSelectedPlace] = useState<string | null>(null);
  const [placeShow, setPlaceShow] = useState<PlaceShow>(SHOW_ALL);
  const [placeLoad, setPlaceLoad] = useState<{ id: string; place: PlaceData | null; error: string } | null>(null);
  // Bumped on leaving a space, so the nucleus page's Participation and People cards re-read what a record saved
  // there changed (a space's last count, who is participating).
  const [participationRefresh, setParticipationRefresh] = useState(0);
  // Bumped on every successful (re)load so DetailView remounts with fresh form state.
  const [detailVersion, setDetailVersion] = useState(0);
  // A one-shot status for the DetailView a reload mounts (e.g. "3 moved in; SRP is being updated").
  const [reloadNotice, setReloadNotice] = useState<string | null>(null);
  // True when the notice reports something that did not save, so it shows as an error.
  const [noticeFailed, setNoticeFailed] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  // The new-nucleus form, when open: `preset` is what its "+ Add" already knew (none from the corner button).
  const [creating, setCreating] = useState<{ preset?: CreatePreset } | null>(null);
  // What is open on each page (cards and bars on a nucleus, clusters/localities/bars on the list; key '' is the
  // list) and where it was scrolled, so going to a child and coming back (in-app or browser Back) finds the page
  // as it was (owner, 2026-11-27). Saved in the tab's sessionStorage (lib/viewState.ts), so a reload does too.
  // Also survives the remount on an in-place reload. viewRef is the page shown now (null until the first shows);
  // restoreRef the page whose scroll to put back once it shows ('' at first: a reload on the list).
  const [openByView, setOpenByView] = useState<Record<string, Record<string, boolean>>>(
    () => typeof window === 'undefined' ? {} : readViewState().open);
  const scrollByView = useRef<Record<string, number> | null>(null);
  const viewRef = useRef<string | null>(null);
  const restoreRef = useRef<string | null>('');
  const openRef = useRef(openByView);
  openRef.current = openByView;

  function scrolls(): Record<string, number> {
    if (scrollByView.current === null) scrollByView.current = readViewState().scroll;
    return scrollByView.current;
  }

  // The page shown now's scroll, then everything, into the tab's storage.
  function saveViewState() {
    if (viewRef.current !== null) scrolls()[viewRef.current] = window.scrollY;
    writeViewState({ open: openRef.current, scroll: scrolls() });
  }

  function setOpen(view: string, key: string, open: boolean) {
    setOpenByView(v => ({ ...v, [view]: { ...v[view], [key]: open } }));
  }

  // Leaving the page shown now for `next`: remember its scroll, and put back `next`'s once it shows.
  function goToView(next: string) {
    saveViewState();
    viewRef.current = null;
    restoreRef.current = next;
  }
  // Shown above the list when the address named a nucleus this user can't open (removed, or no access).
  const [urlNote, setUrlNote] = useState('');
  // The open nucleus is in the address (/?nucleus=<id>, see lib/nucleusUrl.ts) so refresh and the phone's back
  // button keep you on it. rowsRef is the latest list, for the popstate handler; pushedRef says the current
  // history entry is one we pushed, so the in-app Back can step back to the list instead of stacking a new entry.
  // shownRef is what is shown now, for the popstate handler.
  const rowsRef = useRef<NucleusSummary[]>([]);
  const pushedRef = useRef(false);
  const shownRef = useRef<Shown>({ nucleus: null, page: null });
  shownRef.current = { nucleus: selectedNucleus, page: selectedPage, place: selectedPlace };

  function setAddress(name: string | null, rows: NucleusSummary[], mode: 'push' | 'replace', page?: string | null) {
    setHref(nucleusHref(name ? rows.find(r => r.nucleus === name)?.id ?? null : null, page), mode);
  }

  function setHref(href: string, mode: 'push' | 'replace') {
    if (href === window.location.pathname + window.location.search) return;
    if (mode === 'push') { window.history.pushState({ [PUSHED]: true }, '', href); pushedRef.current = true; }
    else window.history.replaceState(null, '', href);
  }

  // openAfter: a nucleus to open once the fresh data (and its permissions) is in.
  // Used after creating a nucleus -- the permissions map loaded at startup has no
  // entry for it, so opening it straight away fell back to NO_ACCESS (read-only).
  function loadInitialData(openAfter?: string, mode: 'push' | 'replace' = 'replace', notice?: string) {
    apiFetch('/api/initial-data')
      .then(r => r.json())
      .then((data: InitialData & { error?: string }) => {
        if (data.error) { setError(data.error); return; }
        setInitialData(data);
        rowsRef.current = data.rows;
        if (openAfter) { setAddress(openAfter, data.rows, mode); loadNucleus(openAfter, null, notice); return; }
        const place = placeIdFromSearch(window.location.search);
        if (place) { loadPlace(place, placePageFromSearch(window.location.search)); return; }
        const fromUrl = nucleusFromUrl(window.location.search, data.rows);
        if (fromUrl.kind === 'open') { loadNucleus(fromUrl.name, pageFromSearch(window.location.search)); return; }
        if (fromUrl.kind === 'missing') {
          setUrlNote("That nucleus wasn't found. It may have been removed, or you may not have access to it.");
          window.history.replaceState(null, '', nucleusHref(null));
        }
        if (opensOneNucleus(data.rows.length, data.openablePlaces.length)) { setAddress(data.rows[0].nucleus, data.rows, 'replace'); loadNucleus(data.rows[0].nucleus); }
      })
      .catch(() => setError('Failed to load. Please refresh.'));
  }

  useEffect(() => {
    // We put the scroll back ourselves (below), after the page's data is in; the browser would do it too early.
    window.history.scrollRestoration = 'manual';
    loadInitialData();
    // A reload or closing the tab: keep where the page is scrolled.
    window.addEventListener('pagehide', saveViewState);
    return () => window.removeEventListener('pagehide', saveViewState);
  }, []);

  useEffect(() => { writeViewState({ open: openByView, scroll: scrolls() }); }, [openByView]);

  useEffect(() => {
    const view = restoreRef.current;
    if (view === null || view !== viewKey({ nucleus: selectedNucleus, page: selectedPage, place: selectedPlace })) return;
    // A space or activity page shows as soon as it mounts; it loads its own data after, so its scroll may land short.
    const shown = view === '' ? initialData !== null : selectedPlace ? placeLoad?.place?.id === selectedPlace : detail !== null && !loadingDetail;
    if (!shown) return;
    restoreRef.current = null;
    viewRef.current = view;
    const y = scrolls()[view] ?? 0;
    requestAnimationFrame(() => window.scrollTo(0, y));
  }, [initialData, selectedNucleus, selectedPage, selectedPlace, placeLoad, detail, loadingDetail]);

  // Browser back/forward: open whatever the address now names, or go to the list. Between a nucleus page and its
  // own pages the loaded nucleus is kept.
  useEffect(() => {
    const onPop = () => {
      pushedRef.current = window.history.state?.[PUSHED] === true;
      const target = addressTarget(window.location.search, rowsRef.current, shownRef.current);
      if (target.kind === 'list') showList();
      else if (target.kind === 'place') { if (target.refetch) loadPlace(target.id, target.page); else showLoadedPlace(target.id, target.page); }
      else if (target.refetch) loadNucleus(target.name, target.page);
      else showLoaded(target.name, target.page);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  function loadNucleus(name: string, page: string | null = null, notice?: string) {
    goToView(viewKey({ nucleus: name, page }));
    setUrlNote('');
    setLoadingDetail(true);
    setSelectedNucleus(name);
    setSelectedPage(page);
    setSelectedPlace(null);
    setDetail(null);
    setReloadNotice(notice ?? null);
    // Only a create passes a notice in here, and only when part of it failed.
    setNoticeFailed(notice !== undefined);
    apiFetch(`/api/nucleus?name=${encodeURIComponent(name)}`)
      .then(r => r.json())
      .then(data => {
        if (data.error) { setError(data.error); return; }
        setDetail(data);
        setDetailVersion(v => v + 1);
      })
      .catch(() => setError('Failed to load nucleus.'))
      .finally(() => setLoadingDetail(false));
  }

  function loadPlace(id: string, page: string | null = null) {
    goToView(viewKey({ nucleus: null, page, place: id }));
    setUrlNote('');
    setDetail(null);
    setSelectedNucleus(null);
    setSelectedPage(page);
    setSelectedPlace(id);
    // The address is set before a place is loaded, whichever way it was reached.
    setPlaceShow(placeShowFromSearch(window.location.search));
    setPlaceLoad(null);
    // Only for the place still shown: a late answer must not replace another page.
    const still = () => shownRef.current.place === id;
    const failed = (error: string) => { if (still()) setPlaceLoad({ id, place: null, error }); };
    apiFetch(`/api/place?id=${encodeURIComponent(id)}`)
      .then(async r => {
        const data = await r.json();
        if (!still()) return;
        if (r.status === 403 || r.status === 404) {
          setHref(nucleusHref(null), 'replace');
          pushedRef.current = false;
          showList();
          setUrlNote("That place wasn't found. It may have been removed, or you may not have access to it.");
          return;
        }
        if (!r.ok) { failed(data.error || 'Could not load this place.'); return; }
        setPlaceLoad({ id, place: data.place, error: '' });
      })
      .catch(() => failed('Could not load this place.'));
  }

  function openPlace(id: string) {
    setHref(placeHref(id), 'push');
    loadPlace(id);
  }

  // The loaded place's page (page null) or one of its gathering spaces, without reading the place again.
  function showLoadedPlace(id: string, page: string | null) {
    if (shownRef.current.page) setParticipationRefresh(n => n + 1);
    goToView(viewKey({ nucleus: null, page, place: id }));
    setSelectedPage(page);
  }

  // One level up, as pageBack: an activity to its list (#538), anything else to the place's page.
  function placePageBack(id: string) {
    if (pushedRef.current) { window.history.back(); return; }
    const up = pageUp(shownRef.current.page);
    setHref(placeHref(id, placeShow, up), 'replace');
    showLoadedPlace(id, up);
  }

  function openPlacePage(id: string, page: string) {
    setHref(placeHref(id, placeShow, page), 'push');
    showLoadedPlace(id, page);
  }

  // A place page's switches: the same page, so the same history entry, and what that entry knows is kept.
  function showInPlace(id: string, show: PlaceShow) {
    setPlaceShow(show);
    window.history.replaceState(window.history.state, '', placeHref(id, show));
  }

  // In-place reload (Refresh, Push to SRP, Delete): no full-page "Loading..." flash.
  function reloadNucleus(name: string, notice?: string) {
    apiFetch(`/api/nucleus?name=${encodeURIComponent(name)}`)
      .then(async r => {
        const outcome = reloadOutcome(r.status);
        if (outcome === 'gone') { handleBack(); return; }
        const data = await r.json();
        if (outcome === 'error' || data.error) { setError(data.error || 'Failed to load nucleus.'); return; }
        setReloadNotice(notice ?? null);
        setNoticeFailed(false);
        setDetail(data);
        setDetailVersion(v => v + 1);
      })
      .catch(() => setError('Failed to load nucleus.'));
  }

  // In-app Back (and a nucleus that has gone): if we pushed this entry, step back so the history stays tidy;
  // the popstate handler then shows the list. Otherwise (arrived by refresh or link) just clear the address.
  // Back to the app that linked here, or on in this one when it gave no returnTo.
  function leaveLink(change: ActivityChange | null) {
    if (link?.returnTo) { window.location.assign(returnHref(link.returnTo, { activity: change?.activityId, change: change?.id })); return; }
    setLink(null);
  }
  const fromLink = (page: string | null) => !!link && page === link.page;
  const linkBack = (page: string | null, back: () => void) => (fromLink(page) && link?.returnTo ? () => leaveLink(null) : back);
  const linkCreate = (page: string | null) => (fromLink(page) && link?.create
    ? { startCreating: true, onCreateClosed: leaveLink }
    : {});

  // The nucleus page's Home button: the list, as a new history entry so the browser's Back returns here.
  function goHome() {
    setLink(null);
    setAddress(null, rowsRef.current, 'push');
    showList();
  }

  function handleBack() {
    if (pushedRef.current) { window.history.back(); return; }
    setAddress(null, rowsRef.current, 'replace');
    showList();
  }

  // The loaded nucleus's page (page null) or one of its own pages, without refetching the nucleus.
  function showLoaded(name: string, page: string | null) {
    if (parsePage(shownRef.current.page)?.kind === 'space') setParticipationRefresh(n => n + 1);
    goToView(viewKey({ nucleus: name, page }));
    setReloadNotice(null);
    setSelectedPage(page);
  }

  function openPage(name: string, page: string) {
    setAddress(name, rowsRef.current, 'push', page);
    showLoaded(name, page);
  }

  // A page's Back: like handleBack, one level up (an activity to its list, anything else to the nucleus page).
  function pageBack(name: string) {
    if (pushedRef.current) { window.history.back(); return; }
    const up = pageUp(shownRef.current.page);
    setAddress(name, rowsRef.current, 'replace', up);
    showLoaded(name, up);
  }

  function showList() {
    goToView('');
    setDetail(null);
    setSelectedNucleus(null);
    setSelectedPage(null);
    setSelectedPlace(null);
    loadInitialData();
  }

  if (error) {
    return (
      <div className="error-state">
        <div>{error}</div>
        <button
          onClick={() => window.location.href = '/signout'}
          style={{ marginTop: 16, fontSize: 13, color: '#3182ce', background: 'none', border: '1px solid #bee3f8', borderRadius: 6, padding: '6px 16px', cursor: 'pointer' }}
        >
          Login with a different account
        </button>
      </div>
    );
  }

  if (!initialData || loadingDetail) {
    return <div className="loading-state">Loading...</div>;
  }

  const createModal = creating && (
    <CreateNucleusModal
      clusterNames={initialData.clusterNames}
      preset={creating.preset}
      onClose={() => setCreating(null)}
      onCreated={(name, notice) => { setCreating(null); loadInitialData(name, 'push', notice); }}
    />
  );
  // "+ Add" under a parent: only when the user can create in the parent's cluster and edit the parent itself
  // (owner, 2026-11-27; cluster-notebook refuses the rest with PARENT_FORBIDDEN).
  const canEdit = (name: string) => !!initialData.access.permissions[norm(name)]?.canWrite;
  const addChild: AddChild = {
    can: parent => { const p = childPreset(initialData.rows, parent); return !!p && initialData.clusterNames.includes(p.cluster) && canEdit(parent); },
    open: parent => { const p = childPreset(initialData.rows, parent); if (p) setCreating({ preset: p }); },
  };

  const createTarget = link ? linkCreateTarget(link.search, initialData.rows) : null;
  if (createTarget) {
    return (
      <HeaderProvider isAdmin={initialData.isAdmin} onHome={goHome}>
        <CreateFromLink {...createTarget} onDone={leaveLink} />
      </HeaderProvider>
    );
  }

  if (selectedPlace) {
    const load = placeLoad?.id === selectedPlace ? placeLoad : null;
    if (!load) return <div className="loading-state">Loading...</div>;
    const view = viewKey({ nucleus: null, page: null, place: selectedPlace });
    const space = parsePage(selectedPage);
    return (
      <HeaderProvider isAdmin={initialData.isAdmin} onHome={goHome}>
        {load.place && space?.kind === 'space' && (
          <SpaceView
            key={selectedPage}
            owner={{ place: load.place.id, name: load.place.name, cluster: load.place.cluster.name }}
            spaceId={space.id}
            canWrite={load.place.canEditSpaces === true}
            onBack={() => placePageBack(selectedPlace)}
          />
        )}
        {load.place && space?.kind === 'activities' && (
          <ActivityListView
            key={selectedPage}
            owner={{ place: load.place.id, name: load.place.name, cluster: load.place.cluster.name }}
            place={{ side: placeShow.side, localities: load.place.type === 'CLUSTER' ? load.place.localities : [{ id: load.place.id, name: load.place.name }] }}
            code={space.code}
            includeChildren={false}
            canWrite={false}
            {...linkCreate(selectedPage)}
            onBack={linkBack(selectedPage, () => placePageBack(selectedPlace))}
            onOpen={id => openPlacePage(selectedPlace, `activity:${space.code}:${id}`)}
          />
        )}
        {load.place && space?.kind === 'activity' && (
          <ActivityView
            key={selectedPage}
            owner={{ place: load.place.id, name: load.place.name, cluster: load.place.cluster.name }}
            code={space.code}
            activityId={space.id}
            canWrite={load.place.canEditActivities === true}
            onBack={linkBack(selectedPage, () => placePageBack(selectedPlace))}
          />
        )}
        {load.place ? (
          // Hidden, not unmounted, while a space shows, as with a nucleus: its changes since it loaded stay.
          <div style={selectedPage ? { display: 'none' } : undefined}>
          <PlaceView
            place={load.place}
            show={placeShow}
            onShow={show => showInPlace(selectedPlace, show)}
            rows={initialData.rows}
            openState={{ open: openByView[view] ?? {}, onOpenChange: (key, open) => setOpen(view, key, open) }}
            addChild={addChild}
            onBack={handleBack}
            onOpenNucleus={name => { setAddress(name, initialData.rows, 'push'); loadNucleus(name); }}
            onOpenPlace={openPlace}
            onOpenSpace={id => openPlacePage(selectedPlace, `space:${id}`)}
            onOpenActivities={code => openPlacePage(selectedPlace, `activities:${code}`)}
            refreshKey={participationRefresh}
            onSaved={change => setPlaceLoad(l => (l?.place && l.id === selectedPlace ? { ...l, place: { ...l.place, ...change } } : l))}
          />
          </div>
        ) : (
          <>
            <AppHeader title="" onBack={handleBack} />
            <div className="error-state">
              <div>{load.error}</div>
              <button type="button" onClick={() => loadPlace(selectedPlace)}
                style={{ marginTop: 16, minHeight: 44, fontSize: 13, color: '#3182ce', background: 'none', border: '1px solid #bee3f8', borderRadius: 6, padding: '6px 16px', cursor: 'pointer' }}>Try again</button>
            </div>
          </>
        )}
        {createModal}
      </HeaderProvider>
    );
  }

  if (detail && selectedNucleus) {
    const perms = initialData.access.permissions[norm(selectedNucleus)] ?? NO_ACCESS;
    const permissions = effectivePermissions(perms, detail.srp.state, detail.srp.action?.action);
    const shownPage = parsePage(selectedPage);
    return (
      <HeaderProvider isAdmin={initialData.isAdmin} onHome={goHome}>
      {/* Keyed by page: these views keep no guard against a previous page's late response. */}
      {shownPage?.kind === 'space' && (
        <SpaceView
          key={selectedPage}
          owner={{ nucleus: selectedNucleus }}
          spaceId={shownPage.id}
          canWrite={permissions.canWrite}
          onBack={() => pageBack(selectedNucleus)}
        />
      )}
      {shownPage?.kind === 'activities' && (
        <ActivityListView
          key={selectedPage}
          owner={{ nucleus: selectedNucleus }}
          code={shownPage.code}
          includeChildren={readScope(deviceStore()) === 'including' || detail.row.nucleusType === 'Area'}
          area={detail.row.nucleusType === 'Area' ? {
            localityName: detail.row.locality || null,
            localities: detail.row.locality ? null : detail.locationOptions.map(l => ({ id: l.id, name: l.name })),
          } : undefined}
          canWrite={permissions.canWrite}
          {...linkCreate(selectedPage)}
          onBack={linkBack(selectedPage, () => pageBack(selectedNucleus))}
          onOpen={id => openPage(selectedNucleus, `activity:${shownPage.code}:${id}`)}
        />
      )}
      {shownPage?.kind === 'activity' && (
        <ActivityView
          key={selectedPage}
          owner={{ nucleus: selectedNucleus }}
          code={shownPage.code}
          activityId={shownPage.id}
          canWrite={permissions.canWrite}
          onBack={linkBack(selectedPage, () => pageBack(selectedNucleus))}
        />
      )}
      {/* Hidden, not unmounted, while another page shows: DetailView builds its form from `detail` only once, so a
          remount would show the page as first loaded and hide the edits autosaved since. */}
      <div style={selectedPage ? { display: 'none' } : undefined}>
      <DetailView
        key={`${selectedNucleus}:${detailVersion}`}
        detail={detail}
        permissions={permissions}
        email={initialData.email}
        showBack={initialData.rows.length > 1}
        onBack={handleBack}
        allPermissions={initialData.access.permissions}
        onSaved={() => {}}
        onReload={notice => reloadNucleus(selectedNucleus, notice)}
        initialNotice={reloadNotice}
        initialNoticeFailed={noticeFailed}
        onRenamed={(newName) => { setDetail(null); setSelectedNucleus(newName); setLoadingDetail(true); loadInitialData(newName); }}
        onOpenNucleus={(name) => { setAddress(name, initialData.rows, 'push'); loadNucleus(name); }}
        canCreateInCluster={initialData.clusterNames.includes(detail.row.cluster)}
        allNucleusNames={initialData.rows.map(r => r.nucleus)}
        parentChoices={parentOptions(initialData.rows, selectedNucleus, detail.row.cluster, canEdit)}
        childCount={initialData.rows.filter(r => r.parentNucleus === selectedNucleus).length}
        rows={initialData.rows}
        addChild={addChild}
        onOpenSpace={space => openPage(selectedNucleus, `space:${space}`)}
        onOpenActivities={code => openPage(selectedNucleus, `activities:${code}`)}
        participationRefresh={participationRefresh}
        cardOpen={openByView[selectedNucleus] ?? {}}
        onCardOpenChange={(key, open) => setOpen(selectedNucleus, key, open)}
      />
      </div>
      {createModal}
      </HeaderProvider>
    );
  }

  // Gates "+Add nucleus" on whether there's any cluster this user can actually
  // create one under (2026-10-05) -- clusterNames is already filtered to exactly
  // those clusters (see /api/initial-data/route.ts), so this is the same check the
  // PUT route itself enforces, not a separate approximation of it. Replaces the
  // old isAdministrator-based gate, which hid this capability from anyone who
  // wasn't also a global Administrator -- a different, much rarer role.
  const canCreateNucleus = initialData.clusterNames.length > 0;

  return (
    <HeaderProvider isAdmin={initialData.isAdmin}>
      {urlNote && (
        <div role="status" style={{ margin: '8px 0', padding: '8px 12px', fontSize: 13, color: '#744210', background: '#fffff0', border: '1px solid #f6e05e', borderRadius: 6, display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
          <span>{urlNote}</span>
          <button type="button" onClick={() => setUrlNote('')} aria-label="Dismiss" style={{ background: 'none', border: 'none', fontSize: 16, cursor: 'pointer', color: '#744210', minWidth: 32, minHeight: 32 }}>×</button>
        </div>
      )}
      <Picker
        rows={initialData.rows}
        email={initialData.email}
        onSelect={(name) => { setAddress(name, initialData.rows, 'push'); loadNucleus(name); }}
        places={initialData.openablePlaces}
        onOpenPlace={openPlace}
        openState={{ open: openByView[''] ?? {}, onOpenChange: (key, open) => setOpen('', key, open) }}
        onAdd={canCreateNucleus ? () => setCreating({}) : undefined}
        personClusters={initialData.personClusterNames ?? []}
        canCreateIn={cluster => initialData.clusterNames.includes(cluster)}
        onAddIn={preset => setCreating({ preset })}
        addChild={addChild}
        onAdmin={initialData.isAdmin ? () => window.location.href = '/admin' : undefined}
      />

      {createModal}
    </HeaderProvider>
  );
}
