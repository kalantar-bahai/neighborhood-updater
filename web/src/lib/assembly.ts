import type { PersonName } from './clusterNotebook/types';
import { individualDisplayName } from './personName';

// A locality's Assembly (#496): its email and phone, and its members with their offices. A member is whoever holds the
// LSA role at the locality, so being added here gives that role. Kept here only, never sent to SRP.
export type Office = 'CHAIR' | 'VICE_CHAIR' | 'SECRETARY' | 'TREASURER';
// One of the four, or the Assembly's own wording.
export type HeldOffice = { office: Office; title: null } | { office: null; title: string };
export type AssemblyMember = { id: string; name: string; inSrp: boolean; canOpen: boolean; offices: HeldOffice[] };
export type Assembly = { email: string | null; phone: string | null; canEdit: boolean; members: AssemblyMember[] };

export const OFFICES: [Office, string][] = [['CHAIR', 'Chair'], ['VICE_CHAIR', 'Vice-chair'], ['SECRETARY', 'Secretary'], ['TREASURER', 'Treasurer']];

export function officesText(offices: HeldOffice[]): string {
  return [...OFFICES.filter(([key]) => offices.some(o => o.office === key)).map(([, label]) => label), ownTitles(offices)].filter(Boolean).join(', ');
}

// As typed in one box, with commas between.
export function ownTitles(offices: HeldOffice[]): string {
  return offices.flatMap(o => (o.office === null ? [o.title] : [])).join(', ');
}

// Each of the four has one holder: who has it, other than this person.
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

// One change the card sends to /api/place/assembly. A contact field left out is unchanged; null clears it.
export type AssemblyChange = { id: string } & (
  | { action: 'contact'; contact: { email?: string | null; phone?: string | null } }
  | { action: 'member'; individualId: string; offices: HeldOffice[] }
  | { action: 'remove'; individualId: string });

function heldOffice(o: unknown): HeldOffice | null {
  const { office, title } = (o ?? {}) as { office?: unknown; title?: unknown };
  const known = OFFICES.find(([key]) => key === office)?.[0];
  if (known) return { office: known, title: null };
  return office === null && typeof title === 'string' && title.trim() ? { office: null, title: title.trim() } : null;
}

// Null for anything that isn't clearly one of the three. Offices must be given: a list replaces what is held.
export function assemblyChange(body: unknown): AssemblyChange | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (typeof b.id !== 'string' || !b.id) return null;
  if (b.action === 'contact') {
    const contact: { email?: string | null; phone?: string | null } = {};
    for (const key of ['email', 'phone'] as const) {
      const value = b[key];
      if (value === undefined) continue;
      if (value !== null && typeof value !== 'string') return null;
      contact[key] = value?.trim() || null;
    }
    return Object.keys(contact).length ? { id: b.id, action: 'contact', contact } : null;
  }
  if (typeof b.individualId !== 'string' || !b.individualId) return null;
  if (b.action === 'remove') return { id: b.id, action: 'remove', individualId: b.individualId };
  if (b.action !== 'member' || !Array.isArray(b.offices)) return null;
  const offices = b.offices.flatMap(o => heldOffice(o) ?? []);
  return offices.length === b.offices.length ? { id: b.id, action: 'member', individualId: b.individualId, offices } : null;
}

// cluster-notebook's Place.assembly (agreed 2026-12-19, their #537): members with an office first, then by family name.
export type AssemblyAnswer = {
  email: string | null; phone: string | null; canEdit: boolean;
  members: { individual: PersonName & { inSrp: boolean }; canOpenDetails: boolean; offices: HeldOffice[] }[];
};

export function assemblyData(a: AssemblyAnswer): Assembly {
  return {
    email: a.email, phone: a.phone, canEdit: a.canEdit,
    members: a.members.map(m => ({
      id: m.individual.id, name: individualDisplayName(m.individual), inSrp: m.individual.inSrp, canOpen: m.canOpenDetails,
      offices: m.offices.map(({ office, title }) => ({ office, title }) as HeldOffice),
    })),
  };
}
