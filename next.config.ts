import type { NextConfig } from "next";
import { parseExtraOrigins } from "./src/lib/extra-origins";

const nextConfig: NextConfig = {
  // better-sqlite3 and sharp are native; keep them external to the server bundle.
  serverExternalPackages: ["better-sqlite3", "sharp"],
  // Let the integration test server use its own build dir so it doesn't clash
  // with a dev server already running on the default `.next`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Dev only: Next blocks /_next/* and HMR from non-localhost hosts, so the
  // page never hydrates there. Same list better-auth trusts (src/lib/auth.ts).
  allowedDevOrigins: parseExtraOrigins(process.env.EXTRA_ORIGINS).map((o) => new URL(o).hostname),
};

export default nextConfig;
