import { useEffect, useRef, useState, type ReactNode } from 'react';
import { apiFetch, readJson } from '@/lib/apiClient';
import { addRows, listQuery, readShown, type ListQuery } from '@/lib/placeLists';

const FAILED = "Couldn't load this list.";
const LINK: React.CSSProperties = { fontSize: 14, color: '#2b6cb0', background: 'none', border: 'none', cursor: 'pointer', minHeight: 44, padding: '0 4px' };
export const MUTED: React.CSSProperties = { fontSize: 13, color: '#718096' };
export const LIST_ROW: React.CSSProperties = {
  display: 'block', width: '100%', minHeight: 44, padding: '8px 4px', border: 'none', borderBottom: '1px solid #edf2f7', background: 'none',
  font: 'inherit', fontSize: 14, color: '#2d3748', textAlign: 'left', overflowWrap: 'anywhere',
};

// One of a place's lists (#495), a page at a time: the first when the card opens or what is asked for changes, the next
// with See more. What was shown stays, dimmed, until the new answer is in; a late answer to an older question is dropped.
// refreshKey changes after a change in the person popup (#514): as many rows as are shown are read again, in place.
export default function PlaceList<T extends { id: string }>({ placeId, query, refreshKey = 0, none, children }: {
  placeId: string; refreshKey?: number; query: ListQuery; none: string; children: (row: T) => ReactNode;
}) {
  const asked = listQuery(placeId, query);
  const [list, setList] = useState<{ asked: string; total: number; rows: T[] } | null>(null);
  const [failed, setFailed] = useState<{ asked: string; error: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const question = `${asked}#${refreshKey}`;
  const latest = useRef(question);

  const read = async (offset: number) => await readJson(await apiFetch(`/api/place/list?${asked}&offset=${offset}`), FAILED) as { total: number; rows: T[] };
  const failure = (e: unknown) => setFailed({ asked, error: e instanceof Error ? e.message : FAILED });

  useEffect(() => {
    latest.current = question;
    let live = true;
    readShown(read, list?.asked === asked ? list.rows.length : 0).then(d => { if (live) { setList({ asked, ...d }); setFailed(null); } }, e => { if (live) failure(e); });
    return () => { live = false; };
    // read and failure use only `asked`; how many rows are shown is only looked at when one of these changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question, attempt]);

  async function more(shown: T[]) {
    setLoadingMore(true); setFailed(null);
    try {
      const d = await read(shown.length);
      if (latest.current !== question) return;
      setList({ asked, total: d.total, rows: addRows(shown, d.rows) });
    } catch (e: unknown) {
      if (latest.current === question) failure(e);
    } finally {
      setLoadingMore(false);
    }
  }

  const error = failed?.asked === asked ? failed.error : '';
  const current = list?.asked === asked;
  return (
    <>
      {error && !current && (
        <div role="alert" style={{ fontSize: 13, color: '#c53030' }}>{error}{' '}
          <button type="button" style={LINK} onClick={() => { setFailed(null); setAttempt(n => n + 1); }}>Try again</button></div>
      )}
      {!list && !error && <div style={MUTED}>Loading…</div>}
      {list && !(error && !current) && (
        <div aria-busy={!current} style={current ? undefined : { opacity: 0.5 }}>
          {list.rows.length === 0 && <div style={MUTED}>{none}</div>}
          {list.rows.map(children)}
          {error && <div role="alert" style={{ fontSize: 13, color: '#c53030', marginTop: 8 }}>{error}</div>}
          {/* The card's title has the whole number, so one here only for a page or a search. */}
          {list.rows.length < list.total
            ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, ...MUTED }}>
                {list.rows.length} of {list.total.toLocaleString('en-US')}
                {current && <button type="button" style={LINK} disabled={loadingMore} onClick={() => void more(list.rows)}>{loadingMore ? 'Loading…' : 'See more'}</button>}
              </div>
            )
            : query.search && list.total > 0 && <div style={{ ...MUTED, marginTop: 8 }}>{list.total.toLocaleString('en-US')} found</div>}
        </div>
      )}
    </>
  );
}

// The sort and the search above a list, as on the People and Families cards. The search is asked for once the typing
// settles.
export function ListControls({ sorts, sort, onSort, label, placeholder, onSearch }: {
  sorts: [string, string][]; sort: string; onSort: (s: string) => void; label: string; placeholder: string; onSearch: (s: string) => void;
}) {
  const [text, setText] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
      <select value={sort} onChange={e => onSort(e.target.value)} aria-label={`Sort ${label}`} style={{ width: 'auto' }}>
        {sorts.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
      <input type="search" value={text} placeholder={placeholder} aria-label={`Search ${label}`} style={{ flex: 1, minWidth: 120 }}
        onChange={e => {
          const value = e.target.value;
          setText(value);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => onSearch(value.trim()), 300);
        }} />
    </div>
  );
}

// What is typed, and what to ask for once the typing settles.
export function useSettled(delay = 300): [string, (v: string) => void, string] {
  const [text, setText] = useState('');
  const [settled, setSettled] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return [text, v => { setText(v); clearTimeout(timer.current); timer.current = setTimeout(() => setSettled(v.trim()), delay); }, settled];
}
