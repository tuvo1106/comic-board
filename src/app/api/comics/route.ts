import { authed, badRequest, ok } from "@/lib/api";
import { comicMetaSchema } from "@/lib/schemas";
import { processUpload } from "@/lib/images";
import { createComic, listComics } from "@/db/queries";
import { autoUpscale, upscaleErrorHeaders, wantsAutoUpscale } from "@/lib/upscale/apply";

export const runtime = "nodejs";

// The optional auto-upscale can take seconds.
export const maxDuration = 120;

/** GET /api/comics?board=<id> — list comics, optionally scoped to a board. */
export async function GET(req: Request) {
  return authed(req, async (userId) => {
    const url = new URL(req.url);
    const board = url.searchParams.get("board");
    return ok(listComics(userId, board));
  });
}

/**
 * POST /api/comics — multipart form:
 *   - file: the cover image
 *   - meta: JSON string matching comicMetaSchema
 *   - upscale: "1" to upscale the cover right after saving (see `autoUpscale`)
 */
export async function POST(req: Request) {
  return authed(req, async (userId) => {
    const form = await req.formData();
    const file = form.get("file");
    const metaRaw = form.get("meta");

    if (!(file instanceof File)) {
      return badRequest("Missing image file");
    }
    if (file.size > 15 * 1024 * 1024) {
      return badRequest("Image exceeds 15MB limit");
    }
    if (typeof metaRaw !== "string") {
      return badRequest("Missing metadata");
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(metaRaw);
    } catch {
      return badRequest("Metadata is not valid JSON");
    }
    const meta = comicMetaSchema.parse(parsedJson);

    const buffer = Buffer.from(await file.arrayBuffer());
    let image;
    try {
      image = await processUpload(buffer);
    } catch {
      // sharp can't decode a non-image (or unreadable) upload — that's a client
      // error, not a server fault, so return 400 rather than letting it 500.
      return badRequest("Not a valid image");
    }

    const comic = createComic({
      userId,
      series: meta.series,
      issueNumber: meta.issueNumber ?? null,
      publisher: meta.publisher ?? null,
      coverDate: meta.coverDate ?? null,
      rating: meta.rating ?? null,
      notes: meta.notes ?? null,
      wanted: meta.wanted ?? false,
      authors: meta.authors,
      artists: meta.artists,
      characters: meta.characters,
      tags: meta.tags,
      boardIds: meta.boardIds,
      image,
    });

    if (!wantsAutoUpscale(form)) return ok(comic, { status: 201 });
    const result = await autoUpscale(userId, comic);
    return ok(result.comic, { status: 201, headers: upscaleErrorHeaders(result.error) });
  });
}
