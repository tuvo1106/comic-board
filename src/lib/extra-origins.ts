/**
 * Parses EXTRA_ORIGINS (comma-separated, e.g. a LAN address for reaching the
 * dev server from another machine) into normalized origins. Shared by
 * next.config.ts (allowedDevOrigins) and auth.ts (trustedOrigins) so the two
 * lists can't disagree.
 *
 * Normalizing to `URL.origin` matters: better-auth compares origins by exact
 * string, so "http://host:3939/" would load the page but still fail sign-in.
 * A malformed entry is skipped with a warning rather than thrown — this runs
 * while next.config loads, where a throw stops every next command.
 *
 * Must not import from `@/` — next.config.ts loads it outside the app's
 * path-alias resolution.
 */
export function parseExtraOrigins(raw: string | undefined): string[] {
  const origins: string[] = [];
  for (const entry of (raw ?? "").split(",")) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    let origin: string;
    try {
      origin = new URL(trimmed).origin;
    } catch {
      origin = "null";
    }
    if (origin === "null") {
      console.warn(
        `EXTRA_ORIGINS: ignoring "${trimmed}" — expected a full origin like http://192.168.1.50:3939`,
      );
      continue;
    }
    if (!origins.includes(origin)) origins.push(origin);
  }
  return origins;
}
