"use client";

import { useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useComics } from "@/lib/client-api";
import { EMPTY_FILTERS, STATUS_OWNED, filtersToParams, type Filters } from "@/lib/filters";
import {
  computeStats,
  ratingBucket,
  MIN_RATED_COVERS,
  type CountBucket,
  type YearPoint,
} from "@/lib/stats";
import { BarChart as BarChartIcon } from "@/components/ui/icons";
import { BarList, Histogram, Panel, StatCard, YearChart, type BarRow } from "./charts";

/** Bars drill through via `filtersToParams` so they can't drift from the URL contract the board parses. */
export function StatsView() {
  const { data: all, isLoading, isError, error } = useComics(null);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const includeWanted = searchParams.get("wanted") === "1";
  // `boardHref` scopes drill-through the same way, so a bar's count matches the board it opens.
  const comics = useMemo(
    () => (includeWanted ? all : all?.filter((c) => !c.wanted)),
    [all, includeWanted],
  );
  const wantedCount = useMemo(() => all?.filter((c) => c.wanted).length ?? 0, [all]);

  const setIncludeWanted = (on: boolean) => {
    const params = new URLSearchParams(searchParams.toString());
    if (on) params.set("wanted", "1");
    else params.delete("wanted");
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  const boardHref = (patch: Partial<Filters>) => boardHrefFor(patch, includeWanted);

  const stats = useMemo(() => computeStats(comics ?? []), [comics]);

  return (
    <>
      {/* Header, tabs, search and upload live in the layout (CollectionChrome). */}
      <main className="mx-auto max-w-[1800px] px-5 py-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Stats</h1>
            <p className="mt-0.5 text-sm text-muted">
              {includeWanted ? "Your collection and wanted list" : "Your collection"} at a glance.
              Click any bar to see those covers.
            </p>
          </div>
          {wantedCount > 0 && (
            <ScopeToggle includeWanted={includeWanted} onChange={setIncludeWanted} />
          )}
        </div>

        {isLoading && <StatsSkeleton />}
        {isError && (
          <p className="py-20 text-center text-danger">
            {(error as Error)?.message ?? "Failed to load comics"}
          </p>
        )}
        {comics && comics.length === 0 && <EmptyStats wanted={all!.length} />}

        {comics && comics.length > 0 && (
          <div className="mt-5 space-y-4">
            <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <StatCard value={String(stats.totals.comics)} label="Covers" />
              <StatCard value={String(stats.totals.series)} label="Series" />
              <StatCard value={String(stats.totals.publishers)} label="Publishers" />
              <StatCard
                value={
                  stats.totals.averageRating === null
                    ? "—"
                    : `${stats.totals.averageRating.toFixed(1)}★`
                }
                label="Average rating"
                hint={`${stats.totals.rated} of ${stats.totals.comics} rated`}
              />
              <StatCard value={String(stats.totals.artists)} label="Cover artists" />
            </section>

            <div className="grid gap-4 lg:grid-cols-2">
              <Panel
                title="By publisher"
                subtitle={
                  stats.totals.publishers === 1
                    ? "1 publisher"
                    : `${stats.totals.publishers} publishers`
                }
              >
                <BarList
                  rows={stats.publishers.map((b) => ({
                    key: b.label,
                    label: b.label,
                    count: b.count,
                    muted: b.value === null,
                    href: b.value ? boardHref({ publishers: [b.value] }) : undefined,
                  }))}
                />
              </Panel>

              <Panel
                title="Ratings"
                subtitle={`${stats.totals.rated} of ${stats.totals.comics} rated`}
              >
                <Histogram
                  columns={stats.ratings.map((r) => ({
                    key: r.label,
                    label: r.label,
                    count: r.count,
                    // Unrated links too — "11 unrated" is only useful if you can
                    // get to the 11. `ratingBucket` is the same function the
                    // counts came from, so the bar and the board agree.
                    href:
                      r.count > 0
                        ? boardHref({ ratings: [ratingBucket(r.rating)] })
                        : undefined,
                    muted: r.rating === null,
                  }))}
                />
              </Panel>

              {/* The only place the undated count is surfaced — keep it if this panel changes. */}
              <Panel
                title="By release year"
                subtitle={
                  stats.totals.undated > 0
                    ? `${peakYearLabel(stats.releaseYears)} · ${stats.totals.undated} undated`
                    : peakYearLabel(stats.releaseYears)
                }
              >
                <YearChart points={stats.releaseYears} />
              </Panel>

              <Panel
                title="Best-rated cover artists"
                subtitle={`Average rating · ${MIN_RATED_COVERS}+ rated covers`}
              >
                <BarList
                  // Fixed 0–5 scale: these bars are the score, not a share of
                  // the leader's score.
                  max={5}
                  rows={stats.bestArtists.map((a) => ({
                    key: a.value,
                    label: a.label,
                    count: a.average,
                    value: a.average.toFixed(1),
                    href: boardHref({ artists: [a.value] }),
                  }))}
                  empty={`No artist has ${MIN_RATED_COVERS} rated covers yet.`}
                />
              </Panel>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Leaderboard
                title="Top series"
                rows={stats.topSeries}
                filter="series"
                href={boardHref}
              />
              <Leaderboard
                title="Top cover artists"
                rows={stats.topArtists}
                filter="artists"
                href={boardHref}
              />
              <Leaderboard
                title="Top authors"
                rows={stats.topAuthors}
                filter="authors"
                href={boardHref}
              />
              <Leaderboard
                title="Top characters"
                rows={stats.topCharacters}
                filter="characters"
                href={boardHref}
              />
            </div>
          </div>
        )}
      </main>
    </>
  );
}

/** A board URL for one filter — routed through the same serializer the board parses. */
function boardHrefFor(patch: Partial<Filters>, includeWanted: boolean): string {
  const status = includeWanted ? [] : [STATUS_OWNED];
  const qs = filtersToParams({ ...EMPTY_FILTERS, status, ...patch }).toString();
  return qs ? `/?${qs}` : "/";
}

function ScopeToggle({
  includeWanted,
  onChange,
}: {
  includeWanted: boolean;
  onChange: (includeWanted: boolean) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Which comics the stats count"
      className="flex items-center gap-0.5 rounded-full border border-border bg-surface p-0.5 text-sm"
    >
      {(
        [
          { v: false, label: "Owned" },
          { v: true, label: "Owned + wanted" },
        ] as const
      ).map(({ v, label }) => (
        <button
          key={label}
          onClick={() => onChange(v)}
          aria-pressed={includeWanted === v}
          className={`h-7 rounded-full px-3 transition ${
            includeWanted === v ? "bg-accent text-accent-fg" : "text-muted hover:text-fg"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function Leaderboard({
  title,
  rows,
  filter,
  href,
}: {
  title: string;
  rows: CountBucket[];
  filter: "series" | "artists" | "authors" | "characters";
  href: (patch: Partial<Filters>) => string;
}) {
  const bars: BarRow[] = rows.map((r) => ({
    key: r.label,
    label: r.label,
    count: r.count,
    href: r.value ? href({ [filter]: [r.value] }) : undefined,
  }));
  return (
    <Panel title={title}>
      <BarList rows={bars} empty="None recorded yet." />
    </Panel>
  );
}

function peakYearLabel(points: YearPoint[]): string {
  const peak = points.reduce<YearPoint | null>(
    (best, p) => (best === null || p.count > best.count ? p : best),
    null,
  );
  if (!peak || peak.count === 0) return "From cover dates";
  return `Peak: ${peak.label} (${peak.count})`;
}

function StatsSkeleton() {
  return (
    <div className="mt-5 space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <div
            key={i}
            className="h-[70px] animate-pulse rounded-[var(--radius-card)] bg-surface-2"
          />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 4 }, (_, i) => (
          <div
            key={i}
            className="h-56 animate-pulse rounded-[var(--radius-card)] bg-surface-2"
          />
        ))}
      </div>
    </div>
  );
}

function EmptyStats({ wanted }: { wanted: number }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-32 text-center">
      <div className="grid h-16 w-16 place-items-center rounded-2xl bg-surface-2 text-muted">
        <BarChartIcon className="h-8 w-8" />
      </div>
      <div>
        <p className="text-lg font-semibold">No stats yet</p>
        <p className="mt-1 text-sm text-muted">
          {wanted > 0
            ? `You don't own any yet — ${wanted === 1 ? "your only one is" : `all ${wanted} of yours are`} on your wanted list. Switch to Owned + wanted to see them.`
            : "Add a few covers and this page will fill in."}
        </p>
      </div>
    </div>
  );
}
