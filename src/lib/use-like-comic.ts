"use client";

import { useComics } from "./client-api";
import type { ComicDTO } from "./types";

/**
 * The comic a `like` filter matches against, from the all-comics list — it may
 * not be on this board. `loading` is true while that list is still on its way,
 * which a board's own list can beat.
 */
export function useLikeState(id: string | null): { comic: ComicDTO | null; loading: boolean } {
  const { data, isPending } = useComics();
  if (!id) return { comic: null, loading: false };
  return { comic: data?.find((c) => c.id === id) ?? null, loading: isPending };
}

export function useLikeComic(id: string | null): ComicDTO | null {
  return useLikeState(id).comic;
}

export function comicTitle(c: Pick<ComicDTO, "series" | "issueNumber">): string {
  return `${c.series}${c.issueNumber ? ` #${c.issueNumber}` : ""}`;
}
