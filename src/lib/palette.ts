/** One dominant colour in CIE Lab, plus the share of the cover it covers (0–1). */
export type PaletteColor = [l: number, a: number, b: number, weight: number];
/** Dominant colours, heaviest first. */
export type Palette = PaletteColor[];

export const PALETTE_SIZE = 5;

/**
 * Largest `paletteDistance` that still reads as "similar colours", tuned by eye
 * on a real ~1500-cover collection: matches under ~10 share a clear colour
 * scheme, by ~13 they only share "dark" or "saturated". A fixed cutoff rather
 * than a top-N, so a cover with no real neighbours shows few results.
 */
export const SIMILAR_THRESHOLD = 11;

const KMEANS_ITERATIONS = 12;

function srgbToLinear(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

/** sRGB (0–255) → CIE Lab under D65. */
export function rgbToLab(r: number, g: number, b: number): [number, number, number] {
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);
  const x = (lr * 0.4124 + lg * 0.3576 + lb * 0.1805) / 0.95047;
  const y = lr * 0.2126 + lg * 0.7152 + lb * 0.0722;
  const z = (lr * 0.0193 + lg * 0.1192 + lb * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

function dist2(p: ArrayLike<number>, q: ArrayLike<number>): number {
  const dl = p[0] - q[0];
  const da = p[1] - q[1];
  const db = p[2] - q[2];
  return dl * dl + da * da + db * db;
}

const round = (n: number, places: number) => Math.round(n * 10 ** places) / 10 ** places;

/**
 * k-means over the pixels in Lab. Deterministic — seeded from the mean and then
 * farthest-point picks — so the same image always yields the same palette.
 */
export function extractPalette(rgb: ArrayLike<number>, channels = 3, k = PALETTE_SIZE): Palette {
  const n = Math.floor(rgb.length / channels);
  if (n === 0) return [];
  const px: [number, number, number][] = new Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * channels;
    px[i] = rgbToLab(rgb[o], rgb[o + 1], rgb[o + 2]);
  }

  const mean: [number, number, number] = [0, 0, 0];
  for (const p of px) for (let c = 0; c < 3; c++) mean[c] += p[c] / n;
  const centroids: [number, number, number][] = [mean];
  const nearest = px.map((p) => dist2(p, mean));
  while (centroids.length < Math.min(k, n)) {
    let far = 0;
    for (let i = 1; i < n; i++) if (nearest[i] > nearest[far]) far = i;
    if (nearest[far] === 0) break; // fewer distinct colours than k
    const next: [number, number, number] = [...px[far]];
    centroids.push(next);
    for (let i = 0; i < n; i++) nearest[i] = Math.min(nearest[i], dist2(px[i], next));
  }

  const assign = new Int32Array(n);
  for (let iter = 0; iter < KMEANS_ITERATIONS; iter++) {
    let moved = false;
    for (let i = 0; i < n; i++) {
      let best = 0;
      for (let c = 1; c < centroids.length; c++) {
        if (dist2(px[i], centroids[c]) < dist2(px[i], centroids[best])) best = c;
      }
      if (assign[i] !== best) moved = true;
      assign[i] = best;
    }
    const sums = centroids.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < n; i++) {
      const s = sums[assign[i]];
      s[0] += px[i][0];
      s[1] += px[i][1];
      s[2] += px[i][2];
      s[3]++;
    }
    sums.forEach((s, c) => {
      if (s[3]) centroids[c] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]];
    });
    if (!moved && iter > 0) break;
  }

  const counts = new Array(centroids.length).fill(0);
  for (let i = 0; i < n; i++) counts[assign[i]]++;
  return centroids
    .map((c, i): PaletteColor => [round(c[0], 1), round(c[1], 1), round(c[2], 1), round(counts[i] / n, 3)])
    .filter((c) => c[3] > 0)
    .sort((x, y) => y[3] - x[3]);
}

/** Weighted mean of each colour's distance (ΔE76) to the closest colour in `to`. */
function directed(from: Palette, to: Palette): number {
  let sum = 0;
  let total = 0;
  for (const c of from) {
    let best = Infinity;
    for (const d of to) best = Math.min(best, dist2(c, d));
    sum += c[3] * Math.sqrt(best);
    total += c[3];
  }
  return total ? sum / total : Infinity;
}

/** Symmetric palette distance in ΔE units — 0 for identical palettes. */
export function paletteDistance(a: Palette, b: Palette): number {
  if (a.length === 0 || b.length === 0) return Infinity;
  return (directed(a, b) + directed(b, a)) / 2;
}

/**
 * Items whose palette is within `threshold` of `reference`, closest first. The
 * reference itself, if present, ranks first at distance 0. Items without a
 * palette yet are left out.
 */
export function rankBySimilarity<T extends { id: string; palette: Palette | null }>(
  items: T[],
  reference: Palette,
  threshold = SIMILAR_THRESHOLD,
): T[] {
  return items
    .flatMap((item) => {
      if (!item.palette) return [];
      const d = paletteDistance(reference, item.palette);
      return d <= threshold ? [{ item, d }] : [];
    })
    .sort((x, y) => x.d - y.d)
    .map((x) => x.item);
}

/** Lab → a CSS colour, for drawing a palette swatch. */
export function labToCss([l, a, b]: PaletteColor): string {
  return `lab(${l}% ${a} ${b})`;
}
