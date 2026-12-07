import { describe, expect, it } from "vitest";
import {
  extractPalette,
  paletteDistance,
  rankBySimilarity,
  rgbToLab,
  type Palette,
} from "./palette";

/** `n` pixels of each colour, as packed RGB. */
function pixels(...runs: [rgb: [number, number, number], n: number][]): Uint8Array {
  return Uint8Array.from(runs.flatMap(([rgb, n]) => Array.from({ length: n }, () => rgb).flat()));
}

describe("rgbToLab", () => {
  it("maps white, black and pure red to their reference Lab values", () => {
    const [wl, wa, wb] = rgbToLab(255, 255, 255);
    expect(wl).toBeCloseTo(100, 0);
    expect(Math.abs(wa) + Math.abs(wb)).toBeLessThan(0.5);
    expect(rgbToLab(0, 0, 0)[0]).toBeCloseTo(0, 5);
    const [rl, ra, rb] = rgbToLab(255, 0, 0);
    expect(rl).toBeCloseTo(53.2, 0);
    expect(ra).toBeCloseTo(80.1, 0);
    expect(rb).toBeCloseTo(67.2, 0);
  });
});

describe("extractPalette", () => {
  it("finds each flat colour with its share of the image, heaviest first", () => {
    const p = extractPalette(pixels([[255, 0, 0], 60], [[0, 0, 255], 30], [[255, 255, 255], 10]));
    expect(p).toHaveLength(3); // fewer distinct colours than PALETTE_SIZE
    expect(p.map((c) => c[3])).toEqual([0.6, 0.3, 0.1]);
    expect(p[0][1]).toBeGreaterThan(70); // red: strongly positive a*
  });

  it("is deterministic", () => {
    const img = pixels([[200, 40, 40], 50], [[30, 30, 30], 25], [[240, 220, 90], 25]);
    expect(extractPalette(img)).toEqual(extractPalette(img));
  });

  it("reads RGBA input when told the channel count", () => {
    const rgba = Uint8Array.from([255, 0, 0, 255, 255, 0, 0, 0]);
    expect(extractPalette(rgba, 4)).toHaveLength(1);
  });

  it("returns an empty palette for an empty image", () => {
    expect(extractPalette(new Uint8Array())).toEqual([]);
  });
});

describe("paletteDistance", () => {
  const red: Palette = [[53, 80, 67, 1]];
  const darkRed: Palette = [[40, 65, 50, 1]];
  const blue: Palette = [[32, 79, -108, 1]];

  it("is zero for identical palettes and symmetric", () => {
    expect(paletteDistance(red, red)).toBe(0);
    expect(paletteDistance(red, blue)).toBe(paletteDistance(blue, red));
  });

  it("ranks a nearby hue closer than a different one", () => {
    expect(paletteDistance(red, darkRed)).toBeLessThan(paletteDistance(red, blue));
  });

  it("weights colours by how much of the cover they cover", () => {
    const mostlyRed: Palette = [[53, 80, 67, 0.9], [32, 79, -108, 0.1]];
    const mostlyBlue: Palette = [[53, 80, 67, 0.1], [32, 79, -108, 0.9]];
    expect(paletteDistance(red, mostlyRed)).toBeLessThan(paletteDistance(red, mostlyBlue));
  });

  it("treats a missing palette as infinitely far", () => {
    expect(paletteDistance([], red)).toBe(Infinity);
  });
});

describe("rankBySimilarity", () => {
  const red: Palette = [[53, 80, 67, 1]];
  const items = [
    { id: "blue", palette: [[32, 79, -108, 1]] as Palette },
    { id: "near", palette: [[50, 75, 62, 1]] as Palette },
    { id: "self", palette: red },
    { id: "pending", palette: null },
  ];

  it("keeps matches within the threshold, closest first, and skips unprocessed covers", () => {
    expect(rankBySimilarity(items, red).map((i) => i.id)).toEqual(["self", "near"]);
  });
});
