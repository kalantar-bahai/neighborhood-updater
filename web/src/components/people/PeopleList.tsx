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

// scrollRef: a caller that hides the list for a while keeps its scroll position (Admin → Roles).
export function PeopleListScroll({ children, scrollRef }: { children: React.ReactNode; scrollRef?: React.Ref<HTMLDivElement> }) {
  return <div ref={scrollRef} style={{ maxHeight: 360, overflowY: 'auto' }}>{children}</div>;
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
