"use client";

import { useComics } from "./client-api";
import type { ComicDTO } from "./types";

/** The comic a `like` filter matches against, from the all-comics list — it may not be on this board. */
export function useLikeComic(id: string | null): ComicDTO | null {
  const { data } = useComics();
  return id ? (data?.find((c) => c.id === id) ?? null) : null;
}

export function comicTitle(c: Pick<ComicDTO, "series" | "issueNumber">): string {
  return `${c.series}${c.issueNumber ? ` #${c.issueNumber}` : ""}`;
}
