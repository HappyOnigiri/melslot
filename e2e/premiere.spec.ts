import type { Page } from "@playwright/test";
import type { GameState } from "../src/engine/types.ts";
import { curtainIds, premiereIds, premieres } from "../src/premiere.ts";
import { finishReveal } from "./award-controls.ts";
import { forceDetails, forceNext, openDebug } from "./debug.ts";
import { expect, fixQuestionRoll, test } from "./fixtures.ts";

const saved = (page: Page): Promise<GameState> =>
  page.evaluate(() => JSON.parse(window.testSave.getItem("melslot.v3")!).s);
const card = "#awardArt[data-confirmed][data-kind=judge]";
const rare = card + " > img[data-premiere]";
const handoff = ".lcd > .award-backing, #awardArt > img";
const pull = (page: Page) => page.click("#lowerPanel");
async function stop(page: Page) {
  for (const key of "213") await page.keyboard.press(key);
}

test.beforeEach(async ({ page }) => {
  const now = Date.UTC(2026, 1, 1);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60000);
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
});
async function announce(page: Page, premiere: string, role?: string) {
  await forceDetails(page, "judge", { kind: "bonus", premiere });
  await pull(page);
  await stop(page);
  if (role) await forceNext(page, role);
  await pull(page);
  await finishReveal(page, "paused");
  await expect(page.locator(card + " strong")).toHaveText("ボーナス確定");
}

test("告知の示唆絵は導光板の裏から復元まで同じ1枚で、通常絵を挟まない", async ({
  page,
}, info) => {
  await fixQuestionRoll(page, 0.501);
  await page.reload();
  await forceDetails(page, "judge", { kind: "bonus", premiere: "auto" });
  await pull(page);
  await stop(page);
  expect((await saved(page)).premiere).toBeUndefined();
  await expect(page.locator(handoff)).toHaveCount(0);
  await pull(page);
  const picture = page.locator(handoff);
  const art = /premiere-studio[.]webp$/;
  await expect(page.locator(".light-guide")).toHaveCount(1);
  await expect(picture).toHaveCount(1);
  await expect(picture).toHaveAttribute("src", art);
  await expect(picture).toHaveJSProperty("complete", true);
  await expect(page.locator(card + " strong")).toHaveCount(0);
  await finishReveal(page, "paused");
  await expect(page.locator(card + " strong")).toHaveText("ボーナス確定");
  await expect(picture).toHaveCount(1);
  await expect(page.locator(rare)).toHaveAttribute("src", art);
  await expect(page.locator(card)).toHaveCSS(
    "background-image",
    /premiere-studio/,
  );
  await expect(page.locator(rare)).toHaveCSS("opacity", "1");
  await page.clock.runFor(2000);
  const budget = await saved(page);
  await page
    .locator(".lcd")
    .screenshot({ path: info.outputPath("premiere.png") });
  await page.reload();
  await expect(picture).toHaveCount(1);
  await expect(page.locator(rare)).toHaveAttribute("src", art);
  await expect(page.locator(rare)).toHaveCSS("animation-name", "none");
  expect((await saved(page)).coins).toBe(budget.coins);
  await stop(page);
  await pull(page);
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "ready",
  );
  await expect(page.locator(rare)).toHaveCount(0);
  expect((await saved(page)).premiere).toBeUndefined();
});

test("告知の示唆絵が遅れても文字と停止を待たせず、通常絵は出さない", async ({
  page,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/assets/premiere-dream.webp", async (route) => {
    await gate;
    await route.continue();
  });
  try {
    await announce(page, "dream");
    await expect(page.locator(card + " > img")).toHaveCount(0);
    await expect(page.locator(card)).not.toHaveCSS(
      "background-image",
      /bonus-celebrate/,
    );
    await page.keyboard.press("2");
    await expect(page.locator(".spinning")).toHaveCount(2);
  } finally {
    release();
  }
  await expect(page.locator(rare)).toHaveAttribute("data-premiere", "dream");
  await expect(page.locator(handoff)).toHaveCount(1);
});

test("プレミアの絵が届かなくても、通常の告知のまま操作を続けられる", async ({
  page,
}) => {
  await page.route("**/assets/premiere-*.webp", (route) => route.abort());
  await announce(page, "plush");
  await expect(page.locator(card + " > img")).toHaveCount(1);
  await expect(page.locator(card + " > img")).toHaveAttribute(
    "src",
    /bonus-celebrate[.]webp$/,
  );
  await stop(page);
  await pull(page);
  await expect(page.locator("#judgeView")).toHaveAttribute(
    "data-step",
    "ready",
  );
});

for (const width of [390, 320])
  test(
    "告知中のびっくりナビは確定の文字に重ならない " + width,
    async ({ page }, info) => {
      await page.setViewportSize({ width, height: 700 });
      await announce(page, "dream", "cherry");
      const nav = page.locator("#bonusOrder[data-rare]");
      await expect(nav).toBeVisible();
      await expect(page.locator(rare)).toHaveCount(1);
      await page.clock.runFor(2000);
      await page
        .locator(".lcd")
        .screenshot({ path: info.outputPath("nav.png") });
      const [order, words, lcd] = await Promise.all(
        ["#bonusOrder", card + " strong", ".lcd"].map((selector) =>
          page.locator(selector).boundingBox(),
        ),
      );
      expect(order!.y).toBeGreaterThanOrEqual(lcd!.y);
      expect(order!.y + order!.height).toBeLessThanOrEqual(words!.y);
    },
  );

test("デバッグの試写タブで通常と5種を見比べても、台の記録は変わらない", async ({
  page,
}) => {
  await openDebug(page, "films");
  const before = await saved(page).catch(() => undefined);
  for (const id of ["none", ...premiereIds]) {
    await openDebug(page, "films");
    await page.click('[data-notice="' + id + '"]');
    await expect(page.locator("#lowerPanel")).toHaveAttribute(
      "data-action",
      "start",
    );
    await page.keyboard.press("Space");
    await finishReveal(page, "paused");
    await expect(page.locator(card + " strong")).toHaveText("ボーナス確定");
    await expect(page.locator(card + " > img")).toHaveCount(1);
    if (id === "none") await expect(page.locator(rare)).toHaveCount(0);
    else await expect(page.locator(rare)).toHaveAttribute("data-premiere", id);
    await openDebug(page, "films");
    await page.click("#endPreview");
    await expect(page.locator("#awardArt")).toBeHidden();
    expect(await saved(page).catch(() => undefined)).toEqual(before);
  }
});

for (const id of ["mel", "nagi"] as const)
  test(
    "ソロ告知を遊技データで拡大して見直せる " + id,
    async ({ page }, info) => {
      await page.setViewportSize({ width: 320, height: 700 });
      await announce(page, id, "cherry");
      await expect(page.locator(rare)).toBeVisible();
      await page.clock.runFor(2000);
      await page.locator(".lcd").screenshot({
        path: info.outputPath(id + ".png"),
        animations: "disabled",
      });
      await page.reload();
      await expect(page.locator(rare)).toHaveAttribute("data-premiere", id);
      await page.click("#menu");
      await page.click("#data");
      await page.click("#openPictures");
      const summary = page.locator("#pictureAlbum summary");
      await expect(summary).toHaveCount(1);
      await expect(summary).toContainText(premieres[id].hint);
      await summary.click();
      await expect(page.locator("#pictureAlbum details > img")).toBeVisible();
      await page
        .locator("#panel")
        .screenshot({ path: info.outputPath("album-" + id + ".png") });
      await page.click("#returnStats");
      await page.click("#ok");
      expect((await saved(page)).pictures?.counts).toEqual({ [id]: 1 });
    },
  );

test("終演の試写はMAX BETで始まり、遊技中の台を変更しない", async ({
  page,
}) => {
  await openDebug(page, "films");
  const before = await saved(page).catch(() => undefined);
  for (const id of ["none", ...curtainIds]) {
    await openDebug(page, "films");
    await page.click('[data-curtain-preview="' + id + '"]');
    await expect(page.locator("#lowerPanel")).toHaveAttribute(
      "data-action",
      "bet",
    );
    await page.keyboard.press("Space");
    await expect(page.locator("#recap")).toBeVisible();
    await expect(page.locator("#tourStill img")).toHaveCount(1);
    await expect(page.locator("#sharePhoto canvas")).toBeVisible();
    if (id === "none")
      await expect(page.locator("[data-curtain]")).toHaveCount(0);
    else
      await expect(page.locator("[data-curtain][data-ready]")).toHaveAttribute(
        "data-curtain",
        id,
      );
    await openDebug(page, "films");
    await page.click("#endPreview");
    await expect(page.locator("#recap")).toBeHidden();
    expect(await saved(page).catch(() => undefined)).toEqual(before);
  }
});
