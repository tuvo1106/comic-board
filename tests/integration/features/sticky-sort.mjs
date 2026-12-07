import { BASE } from "../env.mjs";

/** A sort chosen on a board is remembered for it, and only it, across fresh loads. */
export async function stickySort({ p, ck, sleep, apiJson }) {
  const sortLabel = () =>
    p.evaluate(() =>
      [...document.querySelectorAll("button")]
        .find((b) => b.textContent.trim().startsWith("Sort:"))
        ?.textContent.replace("Sort:", "")
        .trim(),
    );
  const clickText = (t) =>
    p.evaluate(
      (t) => [...document.querySelectorAll("button,[role=menuitem]")].find((b) => b.textContent.trim().endsWith(t))?.click(),
      t,
    );

  await p.goto(BASE, { waitUntil: "networkidle0" });
  await sleep(700);
  await p.evaluate(() =>
    [...document.querySelectorAll("button")].find((b) => b.textContent.trim().startsWith("Sort:"))?.click(),
  );
  await sleep(300);
  await clickText("Series");
  await sleep(500);

  await p.goto(BASE, { waitUntil: "networkidle0" });
  await sleep(700);
  ck((await sortLabel()) === "Series", "My Comics remembers its sort across a fresh load");

  const board = (await apiJson("/api/boards"))[0];
  await p.goto(`${BASE}/board/${board.id}`, { waitUntil: "networkidle0" });
  await sleep(700);
  ck((await sortLabel()) === "Manual order", "a custom board keeps its own default");

  // Leave My Comics on its default for whatever runs next.
  await p.evaluate(() => localStorage.removeItem("comic-board:sort:all"));
}
