// The banner for a change to an activity. The guided changes themselves (complete, suspend, correct) and which are
// offered (allowedActions) come from activity-ui (#21).
import type { ActivityChange } from './clusterNotebook/activities';

// What the page says about a change, as an outcome only (owner 2026-12-03, #270): nothing while it waits for SRP (the
// page already shows it), and for a refused or failed one, worded like a refused person move, the reason and that it was
// undone (the page is back as it was). It stays until dismissed.
export function changeBanner(c: ActivityChange): { text: string; action: 'dismiss'; tone: 'error' } | null {
  const what = `“${c.summary}”`;
  // A merge's roster move: nothing changed on our roster, and the merge records the stop itself (cluster-notebook #331).
  if (c.kind === 'MERGE_MOVE' && (c.status === 'REFUSED' || c.status === 'FAILED')) {
    const head = c.status === 'REFUSED' ? `SRP refused ${what}${c.message ? `: ${c.message}` : ''}.` : `${what} couldn't be sent to SRP.`;
    return { text: `${head} This is part of a merge: see Merge people on the Admin page.`, action: 'dismiss', tone: 'error' };
  }
  if (c.status === 'REFUSED') {
    // SRP had another grade in progress when a completion or suspension was sent; nothing was sent.
    if (c.code === 'SRP_CHANGED') {
      return { text: `SRP changed since this page was loaded, so ${what} wasn't sent${c.message ? `: ${c.message}` : ''}. Reload the page to see what SRP has now.`, action: 'dismiss', tone: 'error' };
    }
    return { text: `SRP refused ${what}${c.message ? `: ${c.message}` : ''}. It was undone.`, action: 'dismiss', tone: 'error' };
  }
  if (c.status === 'FAILED') {
    // A create or completion that may have reached SRP without an answer; cluster-notebook never retries it.
    if (c.code === 'OUTCOME_UNKNOWN') {
      return { text: `SRP didn't answer, so ${what} may or may not be in SRP. Check SRP before trying again.${c.message ? ` (${c.message})` : ''}`, action: 'dismiss', tone: 'error' };
    }
    return { text: `${what} couldn't be sent to SRP. It was undone.`, action: 'dismiss', tone: 'error' };
  }
  return null;
}
