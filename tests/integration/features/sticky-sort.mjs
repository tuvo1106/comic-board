import { BASE } from "../env.mjs";

/** A sort chosen on a board is remembered for it, and only it, and links carry it. */
export async function stickySort({ p, ck, sleep, apiJson }) {
  const forget = () =>
    p.evaluate(() =>
      Object.keys(localStorage)
        .filter((k) => k.startsWith("comic-board:sort:"))
        .forEach((k) => localStorage.removeItem(k)),
    );
  const sortLabel = () =>
    p.evaluate(() =>
      [...document.querySelectorAll("button")]
        .find((b) => b.textContent.trim().startsWith("Sort:"))
        ?.textContent.replace("Sort:", "")
        .trim(),
    );

  await p.goto(BASE, { waitUntil: "networkidle0" });
  await forget(); // earlier tests sort too; start from nothing remembered
  try {
    await p.goto(BASE, { waitUntil: "networkidle0" });
    await sleep(700);
    ck((await sortLabel()) === "Cover date", "with nothing remembered, My Comics opens on its default");

    await p.evaluate(() =>
      [...document.querySelectorAll("button")].find((b) => b.textContent.trim().startsWith("Sort:"))?.click(),
    );
    await sleep(300);
    await p.evaluate(() =>
      [...document.querySelectorAll("[role=menuitem]")].find((b) => b.textContent.trim().endsWith("Series"))?.click(),
    );
    await sleep(500);
    const url = new URL(p.url());
    ck(url.searchParams.get("sort") === "series", "choosing a sort puts it in the URL");

    await p.goto(BASE, { waitUntil: "networkidle0" });
    await sleep(700);
    ck((await sortLabel()) === "Series", "My Comics remembers its sort across a fresh load");
    ck(new URL(p.url()).searchParams.get("sort") === "series", "and writes it into the URL on arrival");

    const boards = await apiJson("/api/boards");
    ck(boards.length > 0, "there is a custom board to compare against");
    if (boards.length) {
      await p.goto(`${BASE}/board/${boards[0].id}`, { waitUntil: "networkidle0" });
      await sleep(700);
      ck((await sortLabel()) === "Manual order", "a custom board keeps its own default");
    }
  } finally {
    await forget();
  }
}
