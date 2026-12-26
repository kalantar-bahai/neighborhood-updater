import type { SrpUnreadablePerson } from '@/lib/clusterNotebook';
import { agoText } from './srpReads';

// The Admin page's "SRP records that couldn't be read" (#613; owner's tutor Q44 A): someone whose latest check set
// records aside, so a change on SRP's side doesn't go unnoticed. One row per person: how many, when, and of what kinds.
export function unreadableRow(p: SrpUnreadablePerson, now: Date): { count: string; when: string | null; kinds: string } {
  const n = p.records.length;
  return {
    count: n === 1 ? '1 record' : `${n} records`,
    when: p.checkedAt ? `checked ${agoText(p.checkedAt, now)}` : null,
    kinds: [...new Set(p.records.map(r => r.section))].join(', '),
  };
}

// Each record, as activity-ui's HistoryStatus says it (v0.7.3): "<section>: <label> — <reason>", with the list after
// the section when there is one.
export function unreadableLines(p: SrpUnreadablePerson): string[] {
  return p.records.map(r => `${r.section}${r.list ? ` (${r.list})` : ''}${r.label ? `: ${r.label}` : ''} — ${r.reason}`);
}
