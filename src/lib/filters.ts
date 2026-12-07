import { RATING_UNRATED, ratingBucket } from "./stats";
import { SIMILAR_THRESHOLD, paletteDistance, type Palette } from "./palette";
import type { ComicDTO, MetaDTO } from "./types";

export interface Filters {
  q: string;
  series: string[];
  publishers: string[];
  authors: string[];
  artists: string[]; // cover artists
  characters: string[];
  tags: string[];
  /** Half-star buckets as strings ("0.5"…"5"), plus "unrated". See `ratingBucket`. */
  ratings: string[];
  /** Empty = all; owned + wanted together is also all. */
  status: string[];
  dateFrom: string | null; // yyyy-mm-dd (inclusive)
  dateTo: string | null; // yyyy-mm-dd (inclusive)
  /** Comic id whose cover colours to match. */
  like: string | null;
}

/** What `applyFilters` needs beyond the URL state: the `like` comic's palette. */
export interface FilterContext {
  likePalette?: Palette | null;
}

export const STATUS_OWNED = "owned";
export const STATUS_WANTED = "wanted";
export const EMPTY_FILTERS: Filters = {
  q: "",
  series: [],
  publishers: [],
  authors: [],
  artists: [],
  characters: [],
  tags: [],
  ratings: [],
  status: [],
  dateFrom: null,
  dateTo: null,
  like: null,
};

export function statusOf(c: ComicDTO): string {
  return c.wanted ? STATUS_WANTED : STATUS_OWNED;
}

export function statusLabel(value: string): string {
  return value === STATUS_WANTED ? "Wanted" : "Owned";
}

export function statusIsAll(status: string[]): boolean {
  return status.length === 0 || [STATUS_OWNED, STATUS_WANTED].every((s) => status.includes(s));
}

export function statusHidesWanted(status: string[]): boolean {
  return !statusIsAll(status) && !status.includes(STATUS_WANTED);
}

/** Display form for a rating filter value — the URL keeps the raw bucket. */
export function ratingLabel(value: string): string {
  return value === RATING_UNRATED ? "Unrated" : `${value}★`;
}

export function filtersActive(f: Filters): boolean {
  return (
    f.q.trim().length > 0 ||
    f.series.length > 0 ||
    f.publishers.length > 0 ||
    f.authors.length > 0 ||
    f.artists.length > 0 ||
    f.characters.length > 0 ||
    f.tags.length > 0 ||
    f.ratings.length > 0 ||
    !statusIsAll(f.status) ||
    f.dateFrom !== null ||
    f.dateTo !== null ||
    f.like !== null
  );
}

export type ChipRemoval =
  | {
      type: "toggle";
      key: "publishers" | "authors" | "artists" | "characters" | "tags" | "ratings";
      value: string;
    }
  | { type: "date"; field: "dateFrom" | "dateTo" }
  | { type: "status" }
  | { type: "like" };

/** A single active-filter chip, carrying its facet so shared values read unambiguously. */
export interface ActiveChip {
  key: string;
  facet: string;
  label: string;
  remove: ChipRemoval;
  /** The `like` comic's palette, drawn as swatches on its chip. */
  palette?: Palette;
}

// Facet → its display prefix and the array key `toggle` acts on, in chip order.
const FACET_CHIPS: {
  key: "publishers" | "authors" | "artists" | "characters" | "tags" | "ratings";
  facet: string;
  prefix: string;
  /** Chips show the display form; the filter value stays URL-shaped. */
  format?: (value: string) => string;
}[] = [
  { key: "publishers", facet: "Publisher", prefix: "p" },
  { key: "authors", facet: "Author", prefix: "au" },
  { key: "artists", facet: "Cover Artist", prefix: "a" },
  { key: "characters", facet: "Character", prefix: "c" },
  { key: "tags", facet: "Tag", prefix: "t" },
  { key: "ratings", facet: "Rating", prefix: "r", format: ratingLabel },
];

/**
 * `q` is excluded: it has its own search UI. `like` names the comic it matches,
 * which the URL doesn't carry.
 */
export function activeChips(
  f: Filters,
  like?: { label: string; palette: Palette | null } | null,
): ActiveChip[] {
  const chips: ActiveChip[] = [];
  if (f.like) {
    chips.push({
      key: "like",
      facet: "Colors like",
      label: like?.label ?? "a removed cover",
      remove: { type: "like" },
      palette: like?.palette ?? undefined,
    });
  }
  for (const { key, facet, prefix, format } of FACET_CHIPS) {
    for (const value of f[key]) {
      chips.push({
        key: `${prefix}-${value}`,
        facet,
        label: format ? format(value) : value,
        remove: { type: "toggle", key, value },
      });
    }
  }
  if (!statusIsAll(f.status)) {
    chips.push({
      key: "status",
      facet: "Status",
      label: f.status.map(statusLabel).join(", "),
      remove: { type: "status" },
    });
  }
  if (f.dateFrom)
    chips.push({ key: "from", facet: "From", label: f.dateFrom, remove: { type: "date", field: "dateFrom" } });
  if (f.dateTo)
    chips.push({ key: "to", facet: "To", label: f.dateTo, remove: { type: "date", field: "dateTo" } });
  return chips;
}

export function countActive(f: Filters): number {
  return (
    f.series.length +
    f.publishers.length +
    f.authors.length +
    f.artists.length +
    f.characters.length +
    f.tags.length +
    f.ratings.length +
    (statusIsAll(f.status) ? 0 : 1) +
    (f.dateFrom ? 1 : 0) +
    (f.dateTo ? 1 : 0) +
    (f.like ? 1 : 0) +
    (f.q.trim() ? 1 : 0)
  );
}

function overlaps(a: string[], b: string[]): boolean {
  const set = new Set(b.map((x) => x.toLowerCase()));
  return a.some((x) => set.has(x.toLowerCase()));
}

/**
 * `MetaDTO` plus the facets that only exist board-side. Ratings aren't in
 * `MetaDTO` because that type is also the `/api/meta` autocomplete payload,
 * where a rating is not a name you type.
 */
export interface BoardFacets extends MetaDTO {
  ratings: { value: string; label: string; count: number }[];
  status: { value: string; label: string; count: number }[];
}

/**
 * Counts over this board's comics, not the library. With `filters`, each facet
 * respects every other active filter but ignores its own selections, so a
 * selected facet still offers its alternatives.
 */
export function computeFacets(
  comics: ComicDTO[],
  filters?: Filters,
  ctx: FilterContext = {},
): BoardFacets {
  const tally = (source: ComicDTO[], pick: (c: ComicDTO) => string[]) => {
    const m = new Map<string, number>();
    for (const c of source) {
      for (const v of pick(c)) {
        if (v) m.set(v, (m.get(v) ?? 0) + 1);
      }
    }
    return [...m.entries()]
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  };
  const scoped = (facet: keyof Filters) =>
    filters ? applyFilters(comics, { ...filters, [facet]: [] }, ctx) : comics;

  // Numeric order (highest first, Unrated last), not the name facets' alphabetical sort.
  const ratingCounts = new Map<string, number>();
  for (const c of scoped("ratings")) {
    const key = ratingBucket(c.rating);
    ratingCounts.set(key, (ratingCounts.get(key) ?? 0) + 1);
  }
  const ratings = [...ratingCounts.entries()]
    .sort(([a], [b]) => {
      if (a === RATING_UNRATED) return 1;
      if (b === RATING_UNRATED) return -1;
      return Number(b) - Number(a);
    })
    .map(([value, count]) => ({ value, label: ratingLabel(value), count }));

  const statusCounts = new Map<string, number>();
  for (const c of scoped("status")) {
    const key = statusOf(c);
    statusCounts.set(key, (statusCounts.get(key) ?? 0) + 1);
  }
  const status = [STATUS_OWNED, STATUS_WANTED]
    .filter((v) => statusCounts.has(v))
    .map((value) => ({
      value,
      label: statusLabel(value),
      count: statusCounts.get(value)!,
    }));

  return {
    ratings,
    status,
    series: tally(scoped("series"), (c) => [c.series]),
    publishers: tally(scoped("publishers"), (c) => (c.publisher ? [c.publisher] : [])),
    authors: tally(scoped("authors"), (c) => c.authors),
    artists: tally(scoped("artists"), (c) => c.artists),
    characters: tally(scoped("characters"), (c) => c.characters),
    tags: tally(scoped("tags"), (c) => c.tags),
  };
}

/**
 * With `like` set but no `ctx.likePalette` (still loading, or the cover has no
 * palette yet) colour matching is skipped rather than hiding everything.
 */
export function applyFilters(comics: ComicDTO[], f: Filters, ctx: FilterContext = {}): ComicDTO[] {
  const q = f.q.trim().toLowerCase();
  const likePalette = f.like ? ctx.likePalette : null;
  return comics.filter((c) => {
    if (q) {
      // issueNumber is intentionally excluded: it's a short numeric token, so a
      // substring match ("3") would spuriously hit "23", "13", "30", etc. Use
      // the exact issue-number field/facet if you need to find a specific issue.
      const haystack = [
        c.series,
        c.publisher ?? "",
        ...c.authors,
        ...c.artists,
        ...c.characters,
        ...c.tags,
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    if (f.series.length && !f.series.includes(c.series)) return false;
    if (f.publishers.length && !(c.publisher && f.publishers.includes(c.publisher))) return false;
    if (f.authors.length && !overlaps(c.authors, f.authors)) return false;
    if (f.artists.length && !overlaps(c.artists, f.artists)) return false;
    if (f.characters.length && !overlaps(c.characters, f.characters)) return false;
    if (f.tags.length && !overlaps(c.tags, f.tags)) return false;
    // Bucketed, not compared numerically: the histogram's "4.5" bar means the
    // 4.5 bucket, and this has to select exactly the covers it counted.
    if (f.ratings.length && !f.ratings.includes(ratingBucket(c.rating))) return false;
    if (!statusIsAll(f.status) && !f.status.includes(statusOf(c))) return false;

    if (f.dateFrom && (!c.coverDate || c.coverDate < f.dateFrom)) return false;
    if (f.dateTo && (!c.coverDate || c.coverDate > f.dateTo)) return false;
    if (likePalette && (!c.palette || paletteDistance(likePalette, c.palette) > SIMILAR_THRESHOLD))
      return false;
    return true;
  });
}

// ---------------------------------------------------------------------------
// URL <-> Filters serialization
// ---------------------------------------------------------------------------

export function filtersFromParams(params: URLSearchParams): Filters {
  // Multi-valued facets use repeated params (?author=A&author=B), not a single
  // delimited value — a raw delimiter would break on any value that contained
  // it (e.g. a "~" or "," in an author name). URLSearchParams handles encoding.
  const getAll = (key: string) => params.getAll(key).filter(Boolean);
  return {
    q: params.get("q") ?? "",
    series: getAll("series"),
    publishers: getAll("publisher"),
    authors: getAll("author"),
    artists: getAll("artist"),
    characters: getAll("character"),
    tags: getAll("tag"),
    ratings: getAll("rating"),
    status: statusFromParams(params),
    dateFrom: params.get("from"),
    dateTo: params.get("to"),
    like: params.get("like"),
  };
}

function statusFromParams(params: URLSearchParams): string[] {
  return params.getAll("status").filter((v) => v === STATUS_OWNED || v === STATUS_WANTED);
}

/** Serialize into a query string, preserving any extra params passed in `base`. */
export function filtersToParams(f: Filters, base?: URLSearchParams): URLSearchParams {
  const p = new URLSearchParams(base);
  [
    "q",
    "series",
    "publisher",
    "author",
    "artist",
    "character",
    "tag",
    "rating",
    "status",
    "from",
    "to",
    "like",
  ].forEach((k) => p.delete(k));
  const appendAll = (key: string, values: string[]) => {
    for (const v of values) p.append(key, v);
  };
  if (f.q.trim()) p.set("q", f.q.trim());
  appendAll("series", f.series);
  appendAll("publisher", f.publishers);
  appendAll("author", f.authors);
  appendAll("artist", f.artists);
  appendAll("character", f.characters);
  appendAll("tag", f.tags);
  appendAll("rating", f.ratings);
  if (!statusIsAll(f.status)) appendAll("status", f.status);
  if (f.dateFrom) p.set("from", f.dateFrom);
  if (f.dateTo) p.set("to", f.dateTo);
  if (f.like) p.set("like", f.like);
  return p;
}
