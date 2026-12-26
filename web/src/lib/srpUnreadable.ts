import type { SrpUnreadablePerson } from '@/lib/clusterNotebook';
import { agoText } from './srpReads';
import { sectionName as section } from './srpSections';

// The Admin page's "SRP records that couldn't be read" (#613; owner's tutor Q44 A): someone whose latest check set
// records aside, so a change on SRP's side doesn't go unnoticed. One row per person: how many, when, and of what kinds.
export function unreadableRow(p: SrpUnreadablePerson, now: Date): { count: string; when: string | null; kinds: string } {
  const n = p.records.length;
  return {
    count: n === 1 ? '1 record' : `${n} records`,
    when: p.checkedAt ? `checked ${agoText(p.checkedAt, now)}` : null,
    kinds: [...new Set(p.records.map(r => section(r.section)))].join(', '),
  };
}

// Each record, as activity-ui's HistoryStatus says it (v0.7.3): "<section>: <study item> — <reason>", with SRP's list
// after the section when there is one.
export function unreadableLines(p: SrpUnreadablePerson): string[] {
  return p.records.map(r => `${section(r.section)}${r.listName ? ` (${r.listName})` : ''}${r.studyItem ? `: ${r.studyItem}` : ''} — ${r.reason}`);
}
