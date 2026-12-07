import { processUpload, readStored, type ProcessedImage } from "@/lib/images";
import { storage, coverDir } from "@/lib/storage";
import { logger } from "@/lib/logger";
import { acceptUpscale } from "@/db/queries";
import type { ComicDTO } from "@/lib/types";
import { getUpscaler, isUpscalerConfigured } from "./index";
import { UPSCALE_ERROR_HEADER, UpscaleError, upscaleTarget, type UpscaleScale } from "./types";

export const AUTO_UPSCALE_SCALE: UpscaleScale = 4;

/**
 * Stores the result as an unreferenced candidate. Null when the cover is already
 * at the width cap — `local.ts` always runs at native 4x, so it would produce a
 * huge PNG only to resample it straight back.
 */
export async function produceUpscale(
  comic: Pick<ComicDTO, "id" | "imageUrl" | "width" | "height">,
  scale: UpscaleScale,
): Promise<{ image: ProcessedImage; label: string } | null> {
  const target = upscaleTarget(comic.width, comic.height, scale);
  if (target.width <= comic.width) return null;

  const upscaler = getUpscaler(); // throws UpscaleError(501) when unconfigured
  const source = await readStored(storage.keyFromUrl(comic.imageUrl));

  const started = Date.now();
  const enlarged = await upscaler.run(source, scale);
  // Without maxWidth the default 1600px cap would resample the enlargement away.
  const image = await processUpload(enlarged, { maxWidth: target.width });

  logger.info("upscale produced", {
    tag: "upscale",
    comicId: comic.id,
    backend: upscaler.id,
    scale,
    from: `${comic.width}x${comic.height}`,
    to: `${image.width}x${image.height}`,
    ms: Date.now() - started,
  });
  return { image, label: upscaler.label };
}

/** Best-effort: the cover is already saved, so a failure returns it unchanged plus a message. */
export async function autoUpscale(
  userId: string,
  comic: ComicDTO,
): Promise<{ comic: ComicDTO; error: string | null }> {
  if (!isUpscalerConfigured()) return { comic, error: null };
  let candidate: ProcessedImage | null = null;
  try {
    const produced = await produceUpscale(comic, AUTO_UPSCALE_SCALE);
    if (!produced) return { comic, error: null };
    candidate = produced.image;
    const updated = await acceptUpscale(userId, comic.id, candidate, {
      ifImagePath: storage.keyFromUrl(comic.imageUrl),
    });
    if (!updated) {
      await storage.deletePrefix(coverDir(candidate.imagePath)).catch(() => {});
      return { comic, error: "The cover changed or was deleted while upscaling" };
    }
    return { comic: updated, error: null };
  } catch (e) {
    if (candidate) await storage.deletePrefix(coverDir(candidate.imagePath)).catch(() => {});
    logger.warn("auto-upscale failed", { tag: "upscale", comicId: comic.id, error: String(e) });
    // Only an UpscaleError's message is client-safe; anything else may carry a
    // binary path or command line.
    return { comic, error: e instanceof UpscaleError ? e.message : "The upscaler failed" };
  }
}

export function wantsAutoUpscale(form: FormData): boolean {
  return form.get("upscale") === "1";
}

export function upscaleErrorHeaders(error: string | null): HeadersInit | undefined {
  return error ? { [UPSCALE_ERROR_HEADER]: encodeURIComponent(error) } : undefined;
}
