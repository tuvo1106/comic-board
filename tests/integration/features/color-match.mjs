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

  // The ranking replaces the sort, so the sort controls must say so and stay inert.
  const pill = await p.evaluate(() => {
    const el = [...document.querySelectorAll("[role=status]")].find((n) => n.textContent.includes("Sort:"));
    return el ? { text: el.textContent, isButton: el.tagName === "BUTTON" } : null;
  });
  ck(pill?.text.includes("Similarity") && !pill.isButton, "the grid's sort control reads 'Similarity' and is inert");

  await (await p.$$("button[aria-label='List view']"))[0].click();
  await sleep(500);
  const before = await p.evaluate(() => location.search);
  const headers = await p.evaluate(() => {
    const hs = [...document.querySelectorAll("button[title='Sorted by colour similarity']")];
    hs[0]?.click();
    return { n: hs.length, inert: hs.every((h) => h.getAttribute("aria-disabled") === "true" && h.tabIndex >= 0) };
  });
  await sleep(300);
  ck(headers.n > 0 && headers.inert, `list headers are aria-disabled but still focusable (${headers.n})`);
  ck((await p.evaluate(() => location.search)) === before, "and clicking one leaves the url alone");
  await (await p.$$("button[aria-label='Grid view']"))[0].click();
  await sleep(300);
}
