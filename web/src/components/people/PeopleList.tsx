import { useLayoutEffect, useRef } from 'react';
import { PersonName } from '../PersonName';

// The People card's list, in parts shared with Admin → Roles (owner, 2026-12-12: "same basic pattern/structure. Reuse
// code if possible"): the filter bar on top (its drop-downs, the name search, an action), the scrolling rows (each the
// name with its SRP dot, then marks), and the count under them, outside the scroll so it stays put.

export type ListFilter = { label: string; value: string; options: { key: string; label: string; group?: string }[]; onChange: (v: string) => void };

// searchLabel: what the search matches, when more than names (Admin → Roles: emails too).
export function PeopleListBar({ filters, search, onSearch, action, searchLabel = 'Search names' }: {
  filters: ListFilter[]; search: string; onSearch: (s: string) => void; action?: React.ReactNode; searchLabel?: string;
}) {
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
      {filters.map(f => {
        // Options with a group show under it (Admin's places: localities, their neighborhoods under them).
        const groups = [...new Set(f.options.map(o => o.group ?? ''))];
        return (
          <select key={f.label} value={f.value} onChange={e => f.onChange(e.target.value)} aria-label={f.label} style={{ width: 'auto', maxWidth: '100%' }}>
            {groups.map(g => {
              const opts = f.options.filter(o => (o.group ?? '') === g).map(o => <option key={o.key} value={o.key}>{o.label}</option>);
              return g ? <optgroup key={g} label={g}>{opts}</optgroup> : opts;
            })}
          </select>
        );
      })}
      <input type="search" value={search} onChange={e => onSearch(e.target.value)} placeholder={`${searchLabel}…`} aria-label={searchLabel} style={{ flex: 1, minWidth: 120 }} />
      {action}
    </div>
  );
}

// scrollRef: the caller's own hold on the box (Admin → Roles keeps its scroll through a re-read).
// openKey: the person open in the list (their row marked data-list-open), or null. While someone is open the box may grow
// to most of the screen, and their header is scrolled to its top, so their details and notes are in view (owner
// 2026-12-14); the page itself moves only if that header would be off screen. Closing puts the box back to 360px, at
// the place in the list it had before.
export const OPEN_MAX_HEIGHT = '85vh';
export function PeopleListScroll({ children, scrollRef, openKey = null }: {
  children: React.ReactNode; scrollRef?: (el: HTMLDivElement | null) => void; openKey?: string | null;
}) {
  const box = useRef<HTMLDivElement | null>(null);
  const before = useRef<number | null>(null);
  const setBox = (el: HTMLDivElement | null) => {
    box.current = el;
    scrollRef?.(el);
  };
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    if (openKey) {
      if (before.current === null) before.current = el.scrollTop;
      const row = el.querySelector<HTMLElement>('[data-list-open]');
      if (!row) return;
      // Again as the panel grows (its details arrive after it opens), until the user scrolls the box themselves.
      let set = -1;
      const align = () => {
        el.scrollTop += row.getBoundingClientRect().top - el.getBoundingClientRect().top;
        set = el.scrollTop;
        row.scrollIntoView?.({ block: 'nearest' });
      };
      align();
      if (typeof ResizeObserver === 'undefined') return;
      const watch = new ResizeObserver(() => { if (el.scrollTop === set) align(); else watch.disconnect(); });
      watch.observe(row);
      return () => watch.disconnect();
    } else if (before.current !== null) {
      el.scrollTop = before.current;
      before.current = null;
    }
  }, [openKey]);
  return <div ref={setBox} style={{ maxHeight: openKey ? OPEN_MAX_HEIGHT : 360, overflowY: 'auto' }}>{children}</div>;
}

// One person: the name with the SRP dot (and anything after it, nameExtra), then marks; the whole row picks them.
export function PeopleListRow({ name, inSrp, nameExtra, marks, second, onPick }: {
  name: string; inSrp: boolean; nameExtra?: React.ReactNode; marks?: React.ReactNode; second?: React.ReactNode; onPick?: () => void;
}) {
  return (
    <div role="button" tabIndex={onPick ? 0 : -1} onClick={onPick} onKeyDown={e => { if (onPick && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onPick(); } }}
      style={{ cursor: onPick ? 'pointer' : 'default', minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <span style={{ fontSize: 14 }}><PersonName name={name} inSrp={inSrp} />{nameExtra}</span>
        {marks}
      </div>
      {second}
    </div>
  );
}

export function PeopleListCount({ children }: { children: React.ReactNode }) {
  return <div style={{ fontSize: 12, color: '#718096', borderTop: '1px solid #e2e8f0', paddingTop: 4, marginTop: 2 }}>{children}</div>;
}

// A search that matches people the filters leave out says so, with a way back (Admin → Roles, the People card):
// "N more match without the filters. Clear filters".
export function MoreWithoutFilters({ count, onClear }: { count: number; onClear: () => void }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 13, color: '#4a5568', marginTop: 6 }}>
      <span>{count === 1 ? '1 more matches' : `${count} more match`} without the filters.</span>
      <button type="button" onClick={onClear}
        style={{ background: 'none', border: 'none', color: '#3182ce', fontSize: 13, cursor: 'pointer', minHeight: 40, padding: 0 }}>Clear filters</button>
    </div>
  );
}
