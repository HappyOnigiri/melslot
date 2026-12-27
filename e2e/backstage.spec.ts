import { key } from "../src/storage.ts";
import { photos } from "../src/album/catalog.ts";
import { initial } from "../src/engine/game.ts";
import { prizes } from "../src/prizes/catalog.ts";
import { exchange } from "../src/prizes/collection.ts";
import { skills } from "../src/skills/catalog.ts";
import { unlockGames } from "../src/skills/progress.ts";
import { openDebug } from "./debug.ts";
import { test, expect } from "./fixtures.ts";
import { productionURL } from "./ports.ts";
import { afterShopIntro, afterSkillIntro, savedGame } from "./save.ts";

test("本番でパスを無料交換。完全リセットで残り、保存領域を消した後も引き継ぎで戻せる", async ({
  page,
}, info) => {
  const s = initial();
  s.games = unlockGames;
  s.skills = afterSkillIntro();
  for (const skill of skills) {
    s.skills.levels[skill.id] = skill.levels.length;
    for (const level of skill.levels) s.skills.spent += level.cost;
  }
  s.prizes = afterShopIntro();
  s.coins += prizes.reduce((n, p) => n + p.cost, 0);
  for (const p of prizes) expect(exchange(s, p.id)).toBe(true);
  s.totalOut = s.skills.spent + s.prizes.spent;
  s.album = { unlocked: [...photos.keys()], unread: [] };
  await page.goto(productionURL);
  await page.evaluate(
    (data) =>
      window.testSave.setItem(
        data.key,
        JSON.stringify({ s: data.s, sound: false }),
      ),
    { key, s },
  );
  await page.reload();
  const menu = page.locator("#debugPanel");
  await expect(menu).toHaveCount(0);
  await page.click("#shop");
  const pass = page.locator('[data-item="backstage"]');
  await expect(pass).toContainText("メダル不要");
  await pass.click();
  await expect(page.locator("#prizeDetail")).toContainText("デバッグ機能");
  await expect(page.locator("#showcase")).toBeInViewport({ ratio: 0.99 });
  await page.screenshot({ path: info.outputPath("pass.png") });
  await page.click("#buy");
  await page.click("#commit");
  await expect(pass).toContainText("解放済み");
  await expect(menu).toBeAttached();
  expect((await savedGame(page)).coins).toBe(s.coins);
  await page.reload();
  await openDebug(page, "run");
  await page.click("#addGames");
  await page.fill("#gameAmount", "1");
  await page.click("#applyGames");
  await expect
    .poll(async () => (await savedGame(page)).games)
    .toBe(s.games + 1);
  await openDebug(page, "run");
  await page.click("#resetData");
  await expect(page.locator("#resetDataConfirm")).toContainText(
    "バックステージパスは残ります",
  );
  await Promise.all([
    page.waitForEvent("load"),
    page.click("#confirmDataReset"),
  ]);
  await expect(menu).toBeAttached();
  expect((await savedGame(page)).games).toBe(0);
  await page.click("#menu");
  await page.click("#data");
  await page.click("#transfer");
  const download = page.waitForEvent("download");
  await page.click("#exportSave");
  const path = info.outputPath("pass.melslot");
  await (await download).saveAs(path);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator("#coins")).toHaveText("500");
  await expect(menu).toHaveCount(0);
  await expect(page.locator("#shop")).toBeHidden();
  await page.click("#menu");
  await page.click("#data");
  await page.click("#transfer");
  await page.setInputFiles("#saveFile", path);
  await expect(menu).toHaveCount(0);
  await page.click("#confirmImport");
  await expect(menu).toBeAttached();
  await page.reload();
  await openDebug(page, "run");
  await expect(page.locator("#resetData")).toBeVisible();
});
