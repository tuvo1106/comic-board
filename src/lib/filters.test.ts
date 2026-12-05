import { describe, expect, it } from "vitest";
import {
  EMPTY_FILTERS,
  activeChips,
  applyFilters,
  computeFacets,
  countActive,
  filtersActive,
  filtersFromParams,
  filtersToParams,
  statusHidesWanted,
  toggleStatus,
  type Filters,
} from "./filters";
import { makeComic } from "./test-fixtures";

const f = (over: Partial<Filters> = {}): Filters => ({ ...EMPTY_FILTERS, ...over });

describe("applyFilters", () => {
  const comics = [
    makeComic({ series: "Batman", publisher: "DC", coverDate: "1963-06-01", tags: ["Facsimile"] }),
    makeComic({ series: "Daredevil", publisher: "Marvel", coverDate: "1982-04-01", artists: ["Frank Miller"], authors: ["Frank Miller"] }),
    makeComic({ series: "Batman", publisher: "DC", coverDate: "2025-11-05", characters: ["Joker"] }),
  ];

  it("returns everything with empty filters", () => {
    expect(applyFilters(comics, f())).toHaveLength(3);
  });

  it("filters by publisher (exact) with AND across facets", () => {
    expect(applyFilters(comics, f({ publishers: ["DC"] }))).toHaveLength(2);
    expect(applyFilters(comics, f({ publishers: ["DC"], characters: ["Joker"] }))).toHaveLength(1);
  });

  it("filters by author/artist via overlap (case-insensitive)", () => {
    expect(applyFilters(comics, f({ authors: ["frank miller"] }))).toHaveLength(1);
    expect(applyFilters(comics, f({ artists: ["Frank Miller"] }))).toHaveLength(1);
  });

  it("multi-select within a facet is OR", () => {
    expect(applyFilters(comics, f({ publishers: ["DC", "Marvel"] }))).toHaveLength(3);
  });

  it("filters by tag", () => {
    expect(applyFilters(comics, f({ tags: ["Facsimile"] }))).toHaveLength(1);
  });

  it("date range is inclusive on both ends and drops undated when a bound is set", () => {
    expect(applyFilters(comics, f({ dateFrom: "1963-06-01", dateTo: "1963-06-01" }))).toHaveLength(1);
    expect(applyFilters(comics, f({ dateFrom: "1970-01-01" }))).toHaveLength(2);
    const withUndated = [...comics, makeComic({ coverDate: null })];
    expect(applyFilters(withUndated, f({ dateTo: "2030-01-01" }))).toHaveLength(3);
  });

  it("free-text search spans series, publisher, authors, artists, characters, tags", () => {
    expect(applyFilters(comics, f({ q: "miller" }))).toHaveLength(1);
    expect(applyFilters(comics, f({ q: "joker" }))).toHaveLength(1);
    expect(applyFilters(comics, f({ q: "marvel" }))).toHaveLength(1);
    expect(applyFilters(comics, f({ q: "facsimile" }))).toHaveLength(1);
  });

  it("excludes issue number from free-text search (avoids noisy numeric substring hits)", () => {
    const withIssue = [makeComic({ series: "X-Men", issueNumber: "266" })];
    expect(applyFilters(withIssue, f({ q: "266" }))).toHaveLength(0);
  });

  describe("rating", () => {
    const rated = [
      makeComic({ rating: 4.5 }),
      makeComic({ rating: 4.5 }),
      makeComic({ rating: 5 }),
      makeComic({ rating: null }),
      makeComic({ rating: 0 }), // 0 is not a rating the UI can set — it's unrated
    ];

    it("selects a half-star bucket, and OR within the facet", () => {
      expect(applyFilters(rated, f({ ratings: ["4.5"] }))).toHaveLength(2);
      expect(applyFilters(rated, f({ ratings: ["4.5", "5"] }))).toHaveLength(3);
    });

    it("selects unrated, counting null and non-positive alike", () => {
      expect(applyFilters(rated, f({ ratings: ["unrated"] }))).toHaveLength(2);
    });

    it("buckets off-step and out-of-range ratings the same way the histogram does", () => {
      // The drill-through is only honest if these two agree — see `ratingBucket`.
      const odd = [makeComic({ rating: 4.4 }), makeComic({ rating: 7 })];
      expect(applyFilters(odd, f({ ratings: ["4.5"] }))).toHaveLength(1);
      expect(applyFilters(odd, f({ ratings: ["5"] }))).toHaveLength(1);
    });
  });
});

describe("computeFacets", () => {
  it("tallies counts scoped to the given comics and sorts values", () => {
    const comics = [
      makeComic({ publisher: "Marvel", tags: ["Variant"] }),
      makeComic({ publisher: "DC", tags: ["Variant", "Facsimile"] }),
      makeComic({ publisher: "DC" }),
    ];
    const facets = computeFacets(comics);
    expect(facets.publishers).toEqual([
      { value: "DC", count: 2 },
      { value: "Marvel", count: 1 },
    ]);
    expect(facets.tags).toEqual([
      { value: "Facsimile", count: 1 },
      { value: "Variant", count: 2 },
    ]);
  });

  it("ignores empty publisher values", () => {
    const facets = computeFacets([makeComic({ publisher: null }), makeComic({ publisher: "" })]);
    expect(facets.publishers).toEqual([]);
  });

  it("scopes other facets to the active filters but leaves each facet self-unfiltered", () => {
    const comics = [
      makeComic({ publisher: "DC", authors: ["Alice"] }),
      makeComic({ publisher: "DC", authors: ["Bob"] }),
      makeComic({ publisher: "Marvel", authors: ["Alice"] }),
      makeComic({ publisher: "Marvel", authors: ["Carol"] }),
    ];
    const facets = computeFacets(comics, f({ publishers: ["DC"] }));
    // Author counts reflect only DC comics.
    expect(facets.authors).toEqual([
      { value: "Alice", count: 1 },
      { value: "Bob", count: 1 },
    ]);
    // Publisher list ignores its own selection, so Marvel is still offered.
    expect(facets.publishers).toEqual([
      { value: "DC", count: 2 },
      { value: "Marvel", count: 2 },
    ]);
  });

  it("offers rating buckets highest first with Unrated last, and only ones in use", () => {
    const comics = [
      makeComic({ rating: 4.5 }),
      makeComic({ rating: 4.5 }),
      makeComic({ rating: 2 }),
      makeComic({ rating: null }),
    ];
    expect(computeFacets(comics).ratings).toEqual([
      { value: "4.5", label: "4.5★", count: 2 },
      { value: "2", label: "2★", count: 1 },
      { value: "unrated", label: "Unrated", count: 1 },
    ]);
  });

  it("without filters, counts span the whole set (backward compatible)", () => {
    const comics = [
      makeComic({ publisher: "DC", authors: ["Alice"] }),
      makeComic({ publisher: "Marvel", authors: ["Alice"] }),
    ];
    expect(computeFacets(comics)).toEqual(computeFacets(comics, f()));
  });
});

describe("filters URL round-trip", () => {
  it("serializes and parses back to the same filters", () => {
    const original = f({
      q: "spider",
      publishers: ["Marvel"],
      authors: ["Stan Lee", "Steve Ditko"],
      tags: ["Key Issue"],
      ratings: ["4.5", "unrated"],
      dateFrom: "1963-01-01",
      dateTo: "1970-12-31",
    });
    const params = filtersToParams(original);
    expect(filtersFromParams(params)).toEqual(original);
  });

  it("round-trips values containing the old delimiter and other hostile chars", () => {
    // Regression: a raw "~" join delimiter split these values apart on read.
    const original = f({
      series: ["Weird~Series", "A & B"],
      authors: ["Doe, Jane", "Tilde~Author"],
      tags: ["50% off", "a=b"],
      q: "cross~man",
    });
    const params = filtersToParams(original);
    expect(filtersFromParams(params)).toEqual(original);
  });

  it("filtersActive / countActive reflect set facets", () => {
    expect(filtersActive(f())).toBe(false);
    expect(countActive(f({ publishers: ["DC"], tags: ["Variant"], dateFrom: "2020-01-01" }))).toBe(3);
    expect(filtersActive(f({ ratings: ["unrated"] }))).toBe(true);
    expect(countActive(f({ ratings: ["4.5", "unrated"] }))).toBe(2);
  });
});

describe("activeChips", () => {
  it("returns no chips for empty filters", () => {
    expect(activeChips(f())).toEqual([]);
  });

  it("tags each chip with its facet so a shared value is unambiguous", () => {
    // "Jim Lee" is both an author and a cover artist — the chips must not collide.
    const chips = activeChips(f({ authors: ["Jim Lee"], artists: ["Jim Lee"] }));
    expect(chips.map((c) => [c.facet, c.label])).toEqual([
      ["Author", "Jim Lee"],
      ["Cover Artist", "Jim Lee"],
    ]);
    // Distinct keys keep the two chips from clobbering each other in the list.
    expect(new Set(chips.map((c) => c.key)).size).toBe(2);
  });

  it("orders facet chips then date chips, and carries the right removal action", () => {
    const chips = activeChips(
      f({ publishers: ["DC"], tags: ["Key Issue"], dateFrom: "2020-01-01", dateTo: "2020-12-31" }),
    );
    expect(chips.map((c) => c.facet)).toEqual(["Publisher", "Tag", "From", "To"]);
    expect(chips[0].remove).toEqual({ type: "toggle", key: "publishers", value: "DC" });
    expect(chips[2].remove).toEqual({ type: "date", field: "dateFrom" });
    expect(chips[3].remove).toEqual({ type: "date", field: "dateTo" });
  });

  it("shows rating chips in display form while removing by the stored value", () => {
    const chips = activeChips(f({ ratings: ["4.5", "unrated"] }));
    expect(chips.map((c) => [c.facet, c.label])).toEqual([
      ["Rating", "4.5★"],
      ["Rating", "Unrated"],
    ]);
    expect(chips[1].remove).toEqual({ type: "toggle", key: "ratings", value: "unrated" });
  });

  it("excludes the free-text query (it has its own search UI)", () => {
    expect(activeChips(f({ q: "spider" }))).toEqual([]);
  });
});

describe("status (owned / wanted)", () => {
  const comics = [
    makeComic({ series: "A" }),
    makeComic({ series: "B", wanted: true }),
    makeComic({ series: "C", wanted: true, publisher: "DC" }),
  ];
  const series = (fs: Filters) => applyFilters(comics, fs).map((c) => c.series);

  it("shows only owned comics by default", () => {
    expect(series(f())).toEqual(["A"]);
    expect(filtersFromParams(new URLSearchParams()).status).toEqual(["owned"]);
    expect(filtersActive(f())).toBe(false);
    expect(countActive(f())).toBe(0);
    expect(activeChips(f())).toEqual([]);
    // The default isn't written to the URL.
    expect(filtersToParams(f()).has("status")).toBe(false);
  });

  it("filters to wanted, and empty or both selected means everything", () => {
    expect(series(f({ status: ["wanted"] }))).toEqual(["B", "C"]);
    expect(series(f({ status: ["owned", "wanted"] }))).toHaveLength(3);
    expect(series(f({ status: [] }))).toHaveLength(3);
  });

  it("round-trips through the URL, with 'all' kept distinct from the default", () => {
    for (const status of [["wanted"], [], ["owned"]]) {
      const filters = f({ status });
      expect(filtersFromParams(filtersToParams(filters))).toEqual(filters);
    }
    expect(filtersToParams(f({ status: [] })).get("status")).toBe("all");
    expect(filtersToParams(f({ status: ["owned", "wanted"] })).get("status")).toBe("all");
  });

  it("picking a status from the default narrows to it rather than adding to Owned", () => {
    expect(toggleStatus(["owned"], "wanted")).toEqual(["wanted"]);
    // Unticking the pre-checked default widens to everything.
    expect(toggleStatus(["owned"], "owned")).toEqual([]);
    // Away from the default it's a plain toggle.
    expect(toggleStatus(["wanted"], "owned")).toEqual(["wanted", "owned"]);
    expect(toggleStatus(["wanted"], "wanted")).toEqual([]);
    expect(toggleStatus([], "wanted")).toEqual(["wanted"]);
  });

  it("ignores unknown status values from the URL", () => {
    const parse = (qs: string) => filtersFromParams(new URLSearchParams(qs)).status;
    expect(parse("status=owned_only")).toEqual(["owned"]);
    expect(parse("status=bogus&status=wanted")).toEqual(["wanted"]);
    expect(parse("status=all")).toEqual([]);
  });

  it("knows which selections hide wanted comics", () => {
    expect(statusHidesWanted(["owned"])).toBe(true);
    expect(statusHidesWanted(["wanted"])).toBe(false);
    expect(statusHidesWanted([])).toBe(false);
  });

  it("a non-default status is one chip that resets to the default", () => {
    expect(countActive(f({ status: ["wanted"] }))).toBe(1);
    expect(activeChips(f({ status: ["wanted"] }))).toEqual([
      { key: "status", facet: "Status", label: "Wanted", remove: { type: "status" } },
    ]);
    expect(activeChips(f({ status: [] }))[0].label).toBe("All");
  });

  it("counts statuses in Owned-then-Wanted order, scoped by the other facets", () => {
    expect(computeFacets(comics, f()).status).toEqual([
      { value: "owned", label: "Owned", count: 1 },
      { value: "wanted", label: "Wanted", count: 2 },
    ]);
    // Only statuses actually present get an option.
    expect(computeFacets(comics, f({ publishers: ["DC"] })).status).toEqual([
      { value: "wanted", label: "Wanted", count: 1 },
    ]);
  });

  it("other facets count only what the default view shows", () => {
    expect(computeFacets(comics, f()).publishers).toEqual([]);
    expect(computeFacets(comics, f({ status: [] })).publishers).toEqual([
      { value: "DC", count: 1 },
    ]);
  });
});
