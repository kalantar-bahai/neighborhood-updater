// The Admin page's "Left out of SRP reads" card (#488, owner's Q226: Administrators and CSOs): the records reads of SRP
// didn't bring in, still open. Browser-safe: types only from clusterNotebook.
import type { SrpLeftOut, SrpReadPart } from './clusterNotebook/admin';
import { formatDate } from './people';
import { individualDisplayName } from '@kalantar-bahai/activity-ui';

// The people of a list are the most, so only the others say what they are.
const KIND: Record<string, string> = {
  NEIGHBOURHOOD: 'Neighborhood', CHILDRENS_CLASS: "Children's class", JUNIOR_YOUTH_GROUP: 'Junior youth group', STUDY_CIRCLE: 'Study circle',
};

// srpMessage: SRP's own words about this record (#545), when it gave any. It can name people: shown only here, never logged.
export type LeftOutRecord = { id: string; text: string; srpMessage: string | null; same: { id: string; name: string; inSrp: boolean } | null };
export type LeftOutLocality = { locality: string; count: number; reasons: { code: string; reason: string; records: LeftOutRecord[] }[] };

// Enough to find it in SRP, and nothing more (coordinator 2026-12-19): no birthdate or contact details.
function recordText(r: SrpLeftOut): string {
  const parts = [KIND[r.kind], r.name, r.neighbourhood, r.startDate && `from ${formatDate(r.startDate)}`, r.alike > 1 && `${r.alike} that look the same`].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'Person';
}

// Look-alikes in SRP are one entry here, so they count as the records they are.
export const leftOutTotal = (list: SrpLeftOut[]) => list.reduce((n, r) => n + r.alike, 0);

// By locality; in each, every reason once (it depends only on the code) with its records, in cluster-notebook's order.
export function leftOutByLocality(list: SrpLeftOut[]): LeftOutLocality[] {
  return [...new Set(list.map(r => r.locality))].sort((a, b) => a.localeCompare(b)).map(locality => {
    const here = list.filter(r => r.locality === locality);
    return {
      locality, count: leftOutTotal(here),
      reasons: [...new Set(here.map(r => r.code))].map(code => {
        const records = here.filter(r => r.code === code);
        return {
          code, reason: records[0].reason,
          records: records.map(r => ({
            id: r.id, text: recordText(r), srpMessage: r.srpMessage?.trim() || null,
            same: r.possibleDuplicate && { id: r.possibleDuplicate.id, name: individualDisplayName(r.possibleDuplicate), inSrp: r.possibleDuplicate.inSrp },
          })),
        };
      }),
    };
  });
}

// How many records one read left out. Null when not known: a read made before this was counted.
export function leftOutCount(parts: SrpReadPart[]): number | null {
  const known = parts.flatMap(p => p.leftOut ?? []);
  return known.length ? known.reduce((a, b) => a + b, 0) : null;
}
