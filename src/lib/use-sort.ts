"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { NATURAL_DIR, parseSortPref, resolveSort, type SortDir, type SortField } from "./sort";

export interface SortState {
  field: SortField;
  dir: SortDir;
  /** Choose a field; choosing the current field toggles the direction. */
  setSort: (field: SortField) => void;
}

const EVENT = "comic-board:sort-change";

function subscribe(cb: () => void): () => void {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * Sort field + direction. The URL (`?sort=` / `?dir=`) wins so links are
 * shareable; without it, each board falls back to the sort last chosen on it
 * (remembered per browser, keyed by `boardKey`), then to `defaultField`
 * (My Comics → cover date, custom boards → manual). See `resolveSort`.
 */
export function useSort(defaultField: SortField, boardKey: string): SortState {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const storageKey = `comic-board:sort:${boardKey}`;

  const raw = useSyncExternalStore(
    subscribe,
    () => read(storageKey),
    () => null,
  );

  const { field, dir } = useMemo(
    () =>
      resolveSort(
        { sort: searchParams.get("sort"), dir: searchParams.get("dir") },
        parseSortPref(raw),
        defaultField,
      ),
    [searchParams, raw, defaultField],
  );

  const setSort = useCallback(
    (next: SortField) => {
      const nextDir: SortDir =
        next === field ? (dir === "asc" ? "desc" : "asc") : NATURAL_DIR[next];

      try {
        localStorage.setItem(storageKey, JSON.stringify({ field: next, dir: nextDir }));
      } catch {
        /* ignore */
      }
      window.dispatchEvent(new Event(EVENT));

      // Omitted at the defaults; the remembered sort written above then
      // resolves to the same thing, so the URL stays clean.
      const params = new URLSearchParams(searchParams.toString());
      if (next === defaultField) params.delete("sort");
      else params.set("sort", next);
      if (nextDir === NATURAL_DIR[next]) params.delete("dir");
      else params.set("dir", nextDir);

      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [router, pathname, searchParams, field, dir, defaultField, storageKey],
  );

  return { field, dir, setSort };
}
