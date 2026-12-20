import type { PersonName } from './clusterNotebook/types';
import { individualDisplayName } from './personName';
import { FIELD_REFUSALS, fieldSyncNote } from './personEdit';
import type { SrpDotInfo } from './srp';

// A locality's Assembly (#496): its members with their offices. A member is whoever holds the
// LSA role at the locality, so being added here gives that role. SRP keeps it as a #LSA- tag in the person's comment
// (#534; cluster-notebook #562): one tag a person, so at most one of the five offices, plus any in the Assembly's own words.
export type Office = 'CHAIR' | 'VICE_CHAIR' | 'SECRETARY' | 'TREASURER' | 'ASSISTANT_SECRETARY';
// One of the five, or the Assembly's own wording.
export type HeldOffice = { office: Office; title: null } | { office: null; title: string };
// How a member's tag stands with SRP, null when SRP has it and nothing is waiting (confirmed with cluster-notebook
// 2026-12-20, their #562). NOT_SENT codes: NOT_IN_SRP, OTHER_LOCALITY (not the person's own locality), NO_TAG, TAG_DIFFERS.
export type AssemblySync = { status: 'ON_ITS_WAY' | 'NOT_SENT' | 'REFUSED' | 'FAILED' | 'CONFLICT'; code: string | null; requestedAt: string | null };
export type AssemblyMember = { id: string; name: string; inSrp: boolean; canOpen: boolean; offices: HeldOffice[]; sync: AssemblySync | null };
export type Assembly = { canEdit: boolean; members: AssemblyMember[] };

export const OFFICES: [Office, string][] = [['CHAIR', 'Chair'], ['VICE_CHAIR', 'Vice-chair'], ['SECRETARY', 'Secretary'], ['TREASURER', 'Treasurer'], ['ASSISTANT_SECRETARY', 'Assistant secretary']];

// TAG_DIFFERS: SRP's tag says something else and nothing was edited here since (cluster-notebook 2026-12-20).
const NOT_SENT: Record<string, string> = {
  NOT_IN_SRP: 'Here only: not in SRP', OTHER_LOCALITY: 'Here only: SRP has them in another locality',
  TAG_DIFFERS: 'SRP says something else for them. Edit them here to send this.',
};

// A person comment save's refusals, in words about a tag rather than an item.
const REFUSALS = { ...FIELD_REFUSALS, COMMENTS_LAYOUT: "SRP's comment needs tidying in SRP before this can be sent" };

// A member's dot (#535), the Identity card's colours (#532): green SRP has their tag, yellow on its way, red here only or not taken.
export function assemblyDot(m: AssemblyMember): SrpDotInfo {
  const s = m.sync;
  if (!s) return { color: 'green', label: 'In SRP' };
  if (s.status === 'ON_ITS_WAY') return { color: 'amber', label: 'On its way to SRP' };
  if (s.status === 'NOT_SENT') return { color: 'red', label: NOT_SENT[s.code ?? ''] ?? 'Here only, not sent to SRP' };
  if (s.status === 'CONFLICT') return { color: 'red', label: 'SRP has a different Assembly tag for them. Your change was not sent.' };
  return { color: 'red', label: fieldSyncNote({ status: s.status, code: s.code }, null, REFUSALS)?.text ?? 'SRP refused this change' };
}

// Whether to read the page again until a member's tag arrives.
export function assemblyWaiting(a: Assembly | null | undefined): boolean {
  return !!a?.members.some(m => m.sync?.status === 'ON_ITS_WAY');
}

export function officesText(offices: HeldOffice[]): string {
  return [...OFFICES.filter(([key]) => offices.some(o => o.office === key)).map(([, label]) => label), ownTitles(offices)].filter(Boolean).join(', ');
}

// As typed in one box, with commas between.
export function ownTitles(offices: HeldOffice[]): string {
  return offices.flatMap(o => (o.office === null ? [o.title] : [])).join(', ');
}

// Each of the five has one holder: who has it, other than this person.
export function officeHolder(a: Assembly, office: Office, exceptId: string): string | null {
  return a.members.find(m => m.id !== exceptId && m.offices.some(o => o.office === office))?.name ?? null;
}

export function officesFrom(ticked: Office[], own: string): HeldOffice[] {
  const titles = new Map<string, string>();
  for (const t of own.split(',').map(s => s.trim()).filter(Boolean)) if (!titles.has(t.toLowerCase())) titles.set(t.toLowerCase(), t);
  return [
    ...OFFICES.filter(([key]) => ticked.includes(key)).map(([office]): HeldOffice => ({ office, title: null })),
    ...[...titles.values()].map((title): HeldOffice => ({ office: null, title })),
  ];
}

// One change the card sends to /api/place/assembly.
export type AssemblyChange = { id: string } & (
  | { action: 'member'; individualId: string; offices: HeldOffice[] }
  | { action: 'remove'; individualId: string });

function heldOffice(o: unknown): HeldOffice | null {
  const { office, title } = (o ?? {}) as { office?: unknown; title?: unknown };
  const known = OFFICES.find(([key]) => key === office)?.[0];
  if (known) return { office: known, title: null };
  return office === null && typeof title === 'string' && title.trim() ? { office: null, title: title.trim() } : null;
}

// Null for anything that isn't clearly one of the two. Offices must be given: a list replaces what is held.
export function assemblyChange(body: unknown): AssemblyChange | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (typeof b.id !== 'string' || !b.id) return null;
  if (typeof b.individualId !== 'string' || !b.individualId) return null;
  if (b.action === 'remove') return { id: b.id, action: 'remove', individualId: b.individualId };
  if (b.action !== 'member' || !Array.isArray(b.offices)) return null;
  const offices = b.offices.flatMap(o => heldOffice(o) ?? []);
  // SRP keeps one tag a person (cluster-notebook #562 refuses more with ONE_OFFICE).
  if (offices.filter(o => o.office).length > 1) return null;
  return offices.length === b.offices.length ? { id: b.id, action: 'member', individualId: b.individualId, offices } : null;
}

// cluster-notebook's Place.assembly (agreed 2026-12-19, their #537): members with an office first, then by family name.
export type AssemblyAnswer = {
  canEdit: boolean;
  members: { individual: PersonName & { inSrp: boolean }; canOpenDetails: boolean; offices: HeldOffice[]; sync?: AssemblySync | null }[];
};

export function assemblyData(a: AssemblyAnswer): Assembly {
  return {
    canEdit: a.canEdit,
    members: a.members.map(m => ({
      id: m.individual.id, name: individualDisplayName(m.individual), inSrp: m.individual.inSrp, canOpen: m.canOpenDetails,
      offices: m.offices.map(({ office, title }) => ({ office, title }) as HeldOffice), sync: m.sync ?? null,
    })),
  };
}
