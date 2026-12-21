'use client';

import { useEffect, useRef, useState } from 'react';
import { apiFetch, readJson } from '@/lib/apiClient';
import type { PlaceShow } from '@/lib/nucleusUrl';
import { addRows, listQuery, readShown, type ListQuery } from '@/lib/placeLists';

const FAILED = "Couldn't load this list.";

export type PlaceListQuery = { filter: string; age: string; search: string; sort: string };
export type PlaceListRead<T> = {
  rows: T[] | null; error: string;
  // The count line's "matching of total", and how many the search finds without the filters (#542), as the nucleus card's.
  matching: number; total: number; withoutFilters: number;
  seeMore: (() => void) | null; loadingMore: boolean;
};

// A locality's or cluster's people or families for the People and Families cards (#542): searched, filtered and paged by
// cluster-notebook, where a nucleus's are all read and filtered in the browser. Off (nothing read) without a place.
export function usePlaceList<T extends { id: string }>(kind: 'people' | 'families', placeId: string | null, show: PlaceShow, q: PlaceListQuery, reloadKey: number): PlaceListRead<T> {
  const base: ListQuery = { kind, ...show, search: q.search, sort: q.sort, finished: false, filter: q.filter, age: q.age };
  const asked = placeId ? listQuery(placeId, base) : '';
  const filtered = q.filter !== 'all' || q.age !== 'all';
  const [list, setList] = useState<{ asked: string; total: number; rows: T[]; all: number; unfiltered: number } | null>(null);
  const [error, setError] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);
  const latest = useRef('');
  const question = `${asked}#${reloadKey}`;

  const read = async (query: string, offset: number) =>
    await readJson(await apiFetch(`/api/place/list?${query}&offset=${offset}`), FAILED) as { total: number; rows: T[] };
  const count = async (over: Partial<ListQuery>) => (await read(`${listQuery(placeId!, { ...base, ...over })}&count=1`, 0)).total;

  useEffect(() => {
    if (!placeId) return;
    latest.current = question;
    let live = true;
    const shown = list?.asked === asked ? list.rows.length : 0;
    Promise.all([
      readShown(offset => read(asked, offset), shown),
      // Everyone the page's switches show, for "of N"; and for a search the filters narrow, how many it finds without them.
      filtered || q.search ? count({ filter: 'all', age: 'all', search: '' }) : null,
      filtered && q.search ? count({ filter: 'all', age: 'all' }) : null,
    ]).then(([d, all, unfiltered]) => {
      if (!live) return;
      setList({ asked, total: d.total, rows: d.rows, all: all ?? d.total, unfiltered: unfiltered ?? d.total });
      setError('');
    }, (e: unknown) => { if (live) setError(e instanceof Error ? e.message : FAILED); });
    return () => { live = false; };
    // read and count use only what `asked` says; how many rows are shown is only looked at when one of these changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question]);

  async function more(rows: T[]) {
    setLoadingMore(true);
    try {
      const d = await read(asked, rows.length);
      if (latest.current === question) setList(l => l && { ...l, total: d.total, rows: addRows(rows, d.rows) });
    } catch (e: unknown) {
      if (latest.current === question) setError(e instanceof Error ? e.message : FAILED);
    }
    setLoadingMore(false);
  }

  const current = list?.asked === asked ? list : null;
  return {
    rows: current?.rows ?? (list ? list.rows : null), error,
    matching: current?.total ?? 0, total: current?.all ?? 0, withoutFilters: current ? Math.max(0, current.unfiltered - current.total) : 0,
    seeMore: current && current.rows.length < current.total ? () => void more(current.rows) : null, loadingMore,
  };
}
