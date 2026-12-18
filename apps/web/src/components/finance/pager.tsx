'use client';

import { useEffect, useState } from 'react';
import { selectCls } from './shared';

export const PAGE_SIZES = [20, 50, 100];

interface PagerProps {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
  noun?: string;
}

/** "Showing 1-20 of 134", Prev / Next, and a rows-per-page choice of 20, 50 or 100. */
export function Pager({ page, pageSize, total, onPage, onPageSize, noun = 'rows' }: PagerProps) {
  const pages = Math.max(Math.ceil(total / pageSize), 1);
  if (total <= PAGE_SIZES[0] && pageSize === PAGE_SIZES[0]) return null;
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
      <span>Showing {from}–{to} of {total} {noun}</span>
      <div className="flex items-center gap-3">
        <label className="flex items-center gap-2">
          Rows per page
          <select value={pageSize} onChange={(e) => onPageSize(Number(e.target.value))} className={`${selectCls} w-auto`}>
            {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <span>Page {page} of {pages}</span>
        <div className="flex gap-2">
          <button className="rounded-md border px-3 py-1 disabled:opacity-40" disabled={page <= 1} onClick={() => onPage(page - 1)}>Prev</button>
          <button className="rounded-md border px-3 py-1 disabled:opacity-40" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
        </div>
      </div>
    </div>
  );
}

/** Page state for a list the server returns whole: slices it and gives the props for <Pager>. */
export function usePaged<T>(rows: T[], noun?: string) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0]);
  const pages = Math.max(Math.ceil(rows.length / pageSize), 1);
  // A shorter list (after a filter) must not leave us on a page that no longer exists.
  useEffect(() => { if (page > pages) setPage(pages); }, [page, pages]);
  return {
    rows: rows.slice((page - 1) * pageSize, page * pageSize),
    pager: { page: Math.min(page, pages), pageSize, total: rows.length, onPage: setPage, onPageSize: (n: number) => { setPageSize(n); setPage(1); }, noun },
  };
}

/** Page state for a list the server pages itself. */
export function useServerPaging(noun: string | undefined, filterKey: unknown) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0]);
  const key = JSON.stringify(filterKey);
  // A new search or filter starts again from the first page.
  useEffect(() => setPage(1), [key]);
  return {
    page,
    pageSize,
    pagerProps: (total: number) => ({ page, pageSize, total, onPage: setPage, onPageSize: (n: number) => { setPageSize(n); setPage(1); }, noun }),
  };
}
