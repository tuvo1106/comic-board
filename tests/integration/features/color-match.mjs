import { BASE } from "../env.mjs";

/**
 * Colour matching: every cover carries a palette, and `?like=<id>` narrows the
 * board to the closest covers with the reference first.
 */
export async function colorMatch({ p, ck, sleep, apiJson }) {
  const all = await apiJson("/api/comics");
  ck(all.every((c) => Array.isArray(c.palette) && c.palette.length > 0), "every cover has a palette");

  const ref = all[0];
  await p.goto(`${BASE}/?like=${ref.id}`, { waitUntil: "networkidle0" });
  await sleep(700);
  const state = await p.evaluate(() => ({
    chip: [...document.querySelectorAll("button")].some((b) => b.textContent.includes("Colors like:")),
    count: Number(
      [...document.querySelectorAll("p")]
        .find((n) => /^\d+\s+covers?$/.test(n.textContent.trim()))
        ?.textContent.match(/\d+/)?.[0] ?? -1,
    ),
    first: document.querySelector("main img")?.getAttribute("alt"),
  }));
  ck(state.chip, "a colour match shows its chip");
  ck(state.count >= 1 && state.count < all.length, `and narrows the board (${state.count} of ${all.length})`);
  const label = `${ref.series}${ref.issueNumber ? ` #${ref.issueNumber}` : ""}`;
  ck(state.first === label, `with the reference cover first (${state.first})`);
}
