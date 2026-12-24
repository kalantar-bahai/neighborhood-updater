import { activityTypeFromParam } from '@kalantar-bahai/activity-ui';

// Opening the app from another app by link (#570): ?new=1 opens a new activity's steps, ?places=<id>,… the places to
// choose from when the link names none, and ?returnTo=<url> where to go back to afterwards. returnTo is only ever an
// https address on kalantar.us or one of its subdomains, on the default port; anything else is ignored.

const ALLOWED = 'kalantar.us';
const MAX_PLACES = 20;

export function safeReturnTo(raw: string | null): string | null {
  if (!raw) return null;
  let url: URL;
  try { url = new URL(raw); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase();
  if (host !== ALLOWED && !host.endsWith(`.${ALLOWED}`)) return null;
  return url.href;
}

// Where to go back to, with the new activity's id once SRP has it, else the waiting create's change id.
export function returnHref(returnTo: string, ids: { activity?: string | null; change?: string | null } = {}): string {
  const url = new URL(returnTo);
  if (ids.activity) url.searchParams.set('activity', ids.activity);
  else if (ids.change) url.searchParams.set('change', ids.change);
  return url.href;
}

export type LinkEntry = { create: boolean; returnTo: string | null; places: string[] };

export function linkEntryFromSearch(search: string): LinkEntry {
  const params = new URLSearchParams(search);
  const places = [...new Set((params.get('places') ?? '').split(',').map(s => s.trim()).filter(Boolean))].slice(0, MAX_PLACES);
  return { create: params.get('new') === '1', returnTo: safeReturnTo(params.get('returnTo')), places };
}

// A link that starts a new activity with no place of its own (/?activities=<kind>&new=1&places=<id>,…): the places to
// choose from, split into the nuclei this user can read (by name, as the nucleus pages ask) and other ids, which are
// asked about as localities. Null for any other address.
export function linkCreateTarget(search: string, rows: { id: string; nucleus: string }[]): { code: 'cc' | 'jyg' | 'sc'; nuclei: string[]; places: string[] } | null {
  const params = new URLSearchParams(search);
  if (params.get('nucleus') || params.get('place')) return null;
  const kind = activityTypeFromParam(params.get('activities'));
  const entry = linkEntryFromSearch(search);
  if (!kind || !entry.create || entry.places.length === 0) return null;
  const byId = new Map(rows.map(r => [r.id, r.nucleus]));
  return {
    code: kind.code as 'cc' | 'jyg' | 'sc',
    nuclei: entry.places.filter(id => byId.has(id)).map(id => byId.get(id)!),
    places: entry.places.filter(id => !byId.has(id)),
  };
}
