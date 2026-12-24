import { activityTypeFromParam } from '@kalantar-bahai/activity-ui';

// The open nucleus lives in the address (/?nucleus=<id>) so a refresh, the phone's back button and a shared link
// all land on it. It is the nucleus's id, not its name: confirmed with cluster-notebook 2026-11-25, Nucleus.id is a
// stable uuid that survives renames, and names may repeat across localities (owner 2026-11-25), so a name could
// point at the wrong nucleus.

const PARAM = 'nucleus';
const PLACE_PARAM = 'place';
const SPACE_PARAM = 'space';
const ACTIVITIES_PARAM = 'activities';
const ACTIVITY_PARAM = 'activity';

export function nucleusIdFromSearch(search: string): string | null {
  const id = new URLSearchParams(search).get(PARAM)?.trim();
  return id ? id : null;
}

// A page shown in place of a nucleus page, as one key: a participation space ("space:<id>"), the list of one kind of
// activity ("activities:<code>", #257) or one activity in it ("activity:<code>:<id>"). In the address it is the
// nucleus page's address plus ?space=<id>, ?activities=<code> or ?activities=<code>&activity=<id>.
export type Page = { kind: 'space'; id: string } | { kind: 'activities'; code: string } | { kind: 'activity'; code: string; id: string };

const isActivityCode = (code: string) => activityTypeFromParam(code) !== null;

export function parsePage(key: string | null): Page | null {
  if (!key) return null;
  const [kind, ...rest] = key.split(':');
  if (kind === 'space' && rest.length > 0) return { kind, id: rest.join(':') };
  if (kind === 'activities' && rest.length === 1 && isActivityCode(rest[0])) return { kind, code: rest[0] };
  if (kind === 'activity' && rest.length > 1 && isActivityCode(rest[0])) return { kind, code: rest[0], id: rest.slice(1).join(':') };
  return null;
}

// Back from a page: an activity goes to its list; a list or a space to the nucleus page (null).
export function pageUp(key: string | null): string | null {
  const page = parsePage(key);
  return page?.kind === 'activity' ? `activities:${page.code}` : null;
}

// Without a nucleus there is nothing to put the page under, so it is dropped.
export function pageFromSearch(search: string): string | null {
  const params = new URLSearchParams(search);
  const space = params.get(SPACE_PARAM)?.trim();
  if (space) return `space:${space}`;
  const code = params.get(ACTIVITIES_PARAM)?.trim();
  if (!code || !isActivityCode(code)) return null;
  const activity = params.get(ACTIVITY_PARAM)?.trim();
  return activity ? `activity:${code}:${activity}` : `activities:${code}`;
}

export function nucleusHref(id: string | null, pageKey?: string | null): string {
  if (!id) return '/';
  const params = new URLSearchParams({ [PARAM]: id });
  setPage(params, pageKey ?? null);
  return `/?${params}`;
}

function setPage(params: URLSearchParams, pageKey: string | null) {
  const page = parsePage(pageKey);
  if (page?.kind === 'space') params.set(SPACE_PARAM, page.id);
  if (page?.kind === 'activities' || page?.kind === 'activity') params.set(ACTIVITIES_PARAM, page.code);
  if (page?.kind === 'activity') params.set(ACTIVITY_PARAM, page.id);
}

// A locality's or cluster's page (#493): /?place=<id>. A nucleus in the same address wins.
export function placeIdFromSearch(search: string): string | null {
  if (nucleusIdFromSearch(search)) return null;
  return new URLSearchParams(search).get(PLACE_PARAM)?.trim() || null;
}

// A place's pages: its gathering spaces (#496), and its activities of one kind and one of them (#538), as a nucleus's.
export function placePageFromSearch(search: string): string | null {
  return pageFromSearch(search);
}

// Whom a place's page shows (#494): everyone, or only those in no nucleus; and by registration. In the address, so
// a reload, Back and a shared link keep them; everyone is the plain address.
export type PlaceShow = { side: 'EVERYONE' | 'NOT_IN_NUCLEUS'; registered: 'ALL' | 'REGISTERED' | 'NOT_REGISTERED' };
export const SHOW_ALL: PlaceShow = { side: 'EVERYONE', registered: 'ALL' };

export function placeShowFromSearch(search: string): PlaceShow {
  const params = new URLSearchParams(search);
  const registered = params.get('registered');
  return {
    side: params.get('show') === 'no-nucleus' ? 'NOT_IN_NUCLEUS' : 'EVERYONE',
    registered: registered === 'yes' ? 'REGISTERED' : registered === 'no' ? 'NOT_REGISTERED' : 'ALL',
  };
}

// page: a gathering space of the place (#496), or its activities (#538).
export function placeHref(id: string, show: PlaceShow = SHOW_ALL, pageKey: string | null = null): string {
  const params = new URLSearchParams({ [PLACE_PARAM]: id });
  setPage(params, pageKey);
  if (show.side === 'NOT_IN_NUCLEUS') params.set('show', 'no-nucleus');
  if (show.registered !== 'ALL') params.set('registered', show.registered === 'REGISTERED' ? 'yes' : 'no');
  return `/?${params}`;
}

type UrlNucleus = { kind: 'none' } | { kind: 'open'; name: string } | { kind: 'missing' };

// Which nucleus the address asks for, among the ones this user can read. 'missing' covers removed nuclei and
// nuclei the user can't see; the caller can't tell those apart, and shouldn't.
export function nucleusFromUrl(search: string, rows: { id: string; nucleus: string }[]): UrlNucleus {
  const id = nucleusIdFromSearch(search);
  if (!id) return { kind: 'none' };
  const row = rows.find(r => r.id === id);
  return row ? { kind: 'open', name: row.nucleus } : { kind: 'missing' };
}

// What is shown: the list (neither), a place's page (its id) or one of its spaces, a nucleus page, or one of its pages (a Page key).
export type Shown = { nucleus: string | null; page: string | null; place?: string | null };

// The key a page's open cards and scroll are saved under: '' for the list, the name for a nucleus page, and a place's
// id, marked, since a place and a nucleus can share a name.
export function viewKey(shown: Shown): string {
  if (shown.place) return shown.page ? `place:${shown.place}#${shown.page}` : `place:${shown.place}`;
  if (!shown.nucleus) return '';
  return shown.page ? `${shown.nucleus}#${shown.page}` : shown.nucleus;
}

type AddressTarget = { kind: 'list' } | { kind: 'place'; id: string; page: string | null; refetch: boolean } | { kind: 'nucleus'; name: string; page: string | null; refetch: boolean };

// What the address (after browser Back or Forward) asks to show, given what is shown now. Moving between a nucleus
// page and its own pages keeps the nucleus already loaded; anything else loads it. The same page again also reloads,
// so the page is put back exactly as a fresh visit would.
export function addressTarget(search: string, rows: { id: string; nucleus: string }[], shown: Shown): AddressTarget {
  const place = placeIdFromSearch(search);
  if (place) {
    const page = placePageFromSearch(search);
    return { kind: 'place', id: place, page, refetch: !(shown.place === place && shown.page !== page) };
  }
  const n = nucleusFromUrl(search, rows);
  if (n.kind !== 'open') return { kind: 'list' };
  const page = pageFromSearch(search);
  return { kind: 'nucleus', name: n.name, page, refetch: !(shown.nucleus === n.name && shown.page !== page) };
}
