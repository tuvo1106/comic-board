import fs from "node:fs/promises";
import sharp from "sharp";
import { newId } from "./ids";
import { storage } from "./storage";
import { extractPalette, type Palette } from "./palette";

/** Output of running an uploaded cover through the resize/blur/store pipeline. */
export interface ProcessedImage {
  id: string;
  imagePath: string; // storage key for the full-size webp
  thumbPath: string; // storage key for the ~500px thumb
  blurDataUrl: string; // tiny base64 placeholder (data URL)
  width: number; // original dimensions
  height: number;
  palette: Palette;
}

const THUMB_WIDTH = 500;
const BLUR_WIDTH = 16;
// Enough pixels for k-means to find the dominant colours, few enough that it's ~10ms.
const PALETTE_SAMPLE = 48;

async function paletteOf(img: ReturnType<typeof sharp>): Promise<Palette> {
  const { data, info } = await img
    .clone()
    .resize(PALETTE_SAMPLE, PALETTE_SAMPLE, { fit: "inside" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return extractPalette(data, info.channels);
}

/** Palette of an already-stored image — used to backfill covers processed before palettes existed. */
export async function storedPalette(key: string): Promise<Palette> {
  return paletteOf(sharp(await readStored(key), { failOn: "none" }));
}
const DEFAULT_MAX_FULL_WIDTH = 1600; // cap the "full" image to keep storage sane

/**
 * Turn an uploaded image buffer into: a full-size webp, a thumbnail webp, and a
 * base64 blur placeholder. Returns dimensions of the (capped) full image so the
 * masonry can reserve aspect-ratio space.
 */
export async function processUpload(
  input: Buffer,
  opts: { maxWidth?: number } = {},
): Promise<ProcessedImage> {
  // The 1600px cap exists to keep uploads of huge scans sane. An upscale has
  // just deliberately produced a bigger image, so it passes its own ceiling
  // rather than having the work immediately resampled away.
  const MAX_FULL_WIDTH = opts.maxWidth ?? DEFAULT_MAX_FULL_WIDTH;
  const id = newId();
  // Decode + EXIF-orient once; clone() per output so full/thumb/blur share the
  // single decoded input instead of re-decoding the buffer four times.
  const base = sharp(input, { failOn: "none" }).rotate();
  const meta = await base.metadata();
  if (!meta.width || !meta.height) {
    throw new Error("Could not read image dimensions");
  }

  // Full image: cap width, re-encode as webp.
  const fullPipeline = base.clone();
  if (meta.width > MAX_FULL_WIDTH) {
    fullPipeline.resize({ width: MAX_FULL_WIDTH });
  }
  const fullBuf = await fullPipeline.webp({ quality: 82 }).toBuffer();
  const fullMeta = await sharp(fullBuf).metadata();
  const width = fullMeta.width ?? meta.width;
  const height = fullMeta.height ?? meta.height;

  const thumbBuf = await base
    .clone()
    .resize({ width: THUMB_WIDTH, withoutEnlargement: true })
    .webp({ quality: 78 })
    .toBuffer();

  const blurBuf = await base
    .clone()
    .resize({ width: BLUR_WIDTH })
    .webp({ quality: 45 })
    .toBuffer();
  const blurDataUrl = `data:image/webp;base64,${blurBuf.toString("base64")}`;
  const palette = await paletteOf(base);

  const imagePath = `covers/${id}/full.webp`;
  const thumbPath = `covers/${id}/thumb.webp`;
  await storage.put(imagePath, fullBuf);
  await storage.put(thumbPath, thumbBuf);

  return { id, imagePath, thumbPath, blurDataUrl, width, height, palette };
}

/** Read a stored cover's bytes. */
export async function readStored(key: string): Promise<Buffer> {
  return fs.readFile(storage.resolve(key));
}

/**
 * Re-derive the dimensions and blur placeholder of an already-stored cover.
 * Used when reverting an upscale: the kept original's size isn't recorded
 * anywhere separately, and re-reading it keeps one source of truth.
 */
export async function describeStored(
  key: string,
): Promise<{ width: number; height: number; blurDataUrl: string; palette: Palette }> {
  const buf = await readStored(key);
  const img = sharp(buf);
  const meta = await img.metadata();
  if (!meta.width || !meta.height) throw new Error("Could not read image dimensions");
  const blurBuf = await img.clone().resize({ width: BLUR_WIDTH }).webp({ quality: 45 }).toBuffer();
  return {
    width: meta.width,
    height: meta.height,
    blurDataUrl: `data:image/webp;base64,${blurBuf.toString("base64")}`,
    palette: await paletteOf(img),
  };
}
