"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { NATURAL_DIR, parseSortPref, resolveSort, type SortDir, type SortField } from "./sort";

export interface SortState {
  field: SortField;
  dir: SortDir;
  /** Choose a field; choosing the current field toggles the direction. */
  setSort: (field: SortField) => void;
}

const keyFor = (boardKey: string) => `comic-board:sort:${boardKey}`;

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

// Read, never watched: the remembered sort only seeds the URL on arrival, so a
// sort chosen in another tab must not re-sort this one under the user.
const noSubscribe = () => () => {};

/** Drop a deleted board's remembered sort. */
export function forgetBoardSort(boardKey: string) {
  try {
    localStorage.removeItem(keyFor(boardKey));
  } catch {
    /* ignore */
  }
}

/**
 * Sort field + direction. The URL (`?sort=` / `?dir=`) is the source of truth,
 * so a copied link always carries the sort it shows. Each board also remembers
 * the last sort chosen on it (per browser, keyed by `boardKey`); arriving with
 * no `?sort=` writes that into the URL, else the board shows `defaultField`
 * (My Comics → cover date, custom boards → manual). See `resolveSort`.
 */
export function useSort(defaultField: SortField, boardKey: string): SortState {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const storageKey = keyFor(boardKey);

  const saved = parseSortPref(useSyncExternalStore(noSubscribe, () => read(storageKey), () => null));
  const urlSort = searchParams.get("sort");
  const urlDir = searchParams.get("dir");

  const { field, dir } = useMemo(
    () => resolveSort({ sort: urlSort, dir: urlDir }, saved, defaultField),
    // `saved` is re-parsed each render; its fields are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [urlSort, urlDir, saved?.field, saved?.dir, defaultField],
  );

  const writeUrl = useCallback(
    (next: SortField, nextDir: SortDir) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("sort", next);
      params.set("dir", nextDir);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [router, pathname, searchParams],
  );

  // Arriving without a sort: put the remembered one in the URL, so the page is
  // already showing it (via `resolveSort`) and a link copied from here keeps it.
  const needsSeed = !urlSort && saved !== null;
  useEffect(() => {
    if (needsSeed) writeUrl(field, dir);
  }, [needsSeed, writeUrl, field, dir]);

  const setSort = useCallback(
    (next: SortField) => {
      const nextDir: SortDir =
        next === field ? (dir === "asc" ? "desc" : "asc") : NATURAL_DIR[next];
      try {
        localStorage.setItem(storageKey, JSON.stringify({ field: next, dir: nextDir }));
      } catch {
        /* ignore */
      }
      writeUrl(next, nextDir);
    },
    [field, dir, storageKey, writeUrl],
  );

  return { field, dir, setSort };
}
