import { test, expect } from "./fixtures.ts";
import type { Page } from "@playwright/test";
import { lengths } from "../src/engine/parody-lengths.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { progress } from "../src/skills/progress.ts";
import { seedSave, savedGame } from "./save.ts";
import { fixTalks, talkRolls } from "./talks.ts";

// Let headless Chrome reserve space for the scrollbar on long lists.
test.use({
  launchOptions: async ({ launchOptions }, use) => {
    await use({ ...launchOptions, ignoreDefaultArgs: ["--hide-scrollbars"] });
  },
});

async function diner(page: Page, skip = false, off = false) {
  const s = initial({ place: "diner", remaining: 40, pending: false });
  s.games = 6500;
  s.since = 9;
  const p = progress(s);
  p.levels = { waitCut: 5, autoPlay: 6 };
  p.introduced = true;
  if (skip) p.autoSkipEffects = true;
  if (off) p.autoAlbumOff = true;
  await fixTalks(page, talkRolls("diner.potato"));
  await seedSave(page, { s, sound: false }, 0.98);
  await page.goto("/");
  await expect(page.locator("#startupLoading")).toHaveCount(0);
}
test("アルバムは筐体から開き、未解除は開かず、既読と写真を保存する", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // The notice disappears after three seconds. Hold its timer while taking
  // the screenshot, even on a runner that takes longer to paint the cabinet.
  const now = Date.now();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 1000);
  await page.goto("/");
  await expect(page.locator("#startupLoading")).toHaveCount(0);
  const album = page.locator("#album");
  await expect(album).toHaveAccessibleName("実績アルバム");
  await expect(album).not.toHaveAttribute("data-new");
  const notice = page.locator("#albumNotice");
  await expect(notice).toBeVisible();
  await notice.evaluate(async (el) => {
    await Promise.all(el.getAnimations().map((a) => a.finished));
  });
  const logo = (await page.locator(".faceplate h1").boundingBox())!;
  expect((await notice.boundingBox())!.y).toBeGreaterThan(logo.y + logo.height);
  await page.screenshot({
    path: "test-results/" + info.project.name + "/album-notice.png",
  });
  await page.click("#albumNotice");
  await page.clock.resume();
  await expect(page.locator("#panelTitle")).toHaveText("実績アルバム");
  const rows = page.locator(".album-row");
  await expect(rows).toHaveCount(127);
  await expect(page.locator('[data-photo="14"]')).toContainText(
    "DUAL DRIVEに突入する",
  );
  await expect(page.locator('[data-photo="68"]')).toContainText(
    "ライブRUSH中に中段チェリーを引くと…？",
  );
  await expect(page.locator('[data-photo="60"]')).toBeDisabled();
  await expect(page.locator(".album-row:disabled img")).toHaveCount(0);
  await page.screenshot({
    path: "test-results/" + info.project.name + "/album-list.png",
  });
  await page.click('[data-filter="2"]');
  await expect(rows).toHaveCount(126);
  const tabs = page.locator("#albumFilters");
  const bounds = await tabs.boundingBox();
  await page.click('[data-filter="1"]');
  await expect(rows).toHaveCount(1);
  expect(await tabs.boundingBox()).toEqual(bounds);
  await expect(rows.locator("em")).toHaveText("新着");
  await rows.click();
  const memory = page.locator(".photo-memory");
  await expect(memory).toBeVisible();
  await expect(page.locator("#zoomPhoto img")).toHaveJSProperty(
    "complete",
    true,
  );
  expect((await memory.boundingBox())!.y).toBeGreaterThan(
    (await page.locator("#photoTitle").boundingBox())!.y,
  );
  await page.screenshot({
    path: "test-results/" + info.project.name + "/album-detail.png",
  });
  await page.click("#zoomPhoto");
  await expect(page.locator("#photoSheet")).toHaveAttribute("data-zoom", "");
  await page.keyboard.press("Escape");
  await expect(page.locator(".photo-memory")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#photoSheet")).toBeHidden();
  await page.click("#ok");
  await expect(album).toBeFocused();
  await page.reload();
  await expect(page.locator("#startupLoading")).toHaveCount(0);
  await album.click();
  await expect(page.locator("#panelTitle")).toHaveText("実績アルバム");
  await expect(page.locator(".album-thumb em")).toHaveCount(0);
  await page.click("#ok");
  await page.click("#menu");
  await page.click("#data");
  await expect(page.locator("#transfer")).toBeVisible();
  await page.click("#returnMenu");
  await expect(page.locator("#data")).toBeFocused();
});
for (const skip of [true, false]) {
  test(
    "未解除の会話で自動停止し、手動の第3停止で取得　演出オフ=" + skip,
    async ({ page }) => {
      await diner(page, skip);
      for (let i = 0; i < 5; i++) await page.click("#spinRate");
      await expect(page.locator("#spinRate")).toHaveText("×32");
      await page.click("#spinRun");
      await expect(page.locator("#spinRun")).toHaveAttribute(
        "aria-pressed",
        "false",
      );
      const state = await savedGame(page);
      expect(state.spin?.talk?.id).toBe("diner.potato");
      expect(state.spin?.stopped).toEqual([]);
      expect(state.album?.unlocked).not.toContain(113);
      for (const key of "123") await page.keyboard.press(key);
      await expect(page.locator("#albumNotice")).toBeVisible();
      expect((await savedGame(page)).album?.unlocked).toContain(113);
      await page.click("#albumNotice");
      await expect(page.locator('[data-photo="113"] em')).toBeInViewport();
    },
  );
}
for (const skip of [false, true])
  test(
    "未解除の自動停止をOFFにして通過した会話は登録しない　演出オフ=" + skip,
    async ({ page }) => {
      await diner(page, skip, true);
      for (let i = 0; i < 5; i++) await page.click("#spinRate");
      await page.click("#spinRun");
      await expect
        .poll(async () => (await savedGame(page)).games)
        .toBeGreaterThan(6500);
      await page.click("#spinRun");
      const s = await savedGame(page);
      expect(s.album?.unlocked).toContain(25);
      expect(s.album?.unlocked).not.toContain(113);
    },
  );

test("プレミアの最終カット待ちで再読込しても手動の最終停止だけを記録する", async ({
  page,
}) => {
  const s = initial({ place: "night", remaining: 40, pending: false });
  for (let i = 0; i < lengths.notebook; i++) {
    expect(start(s, i ? "miss" : "middleCherry", () => 0.98)).toBeTruthy();
    for (const reel of [0, 1, 2]) expect(stop(s, reel)).toBeTruthy();
  }
  expect(s.parody?.turn).toBe(lengths.notebook);
  s.album = { unlocked: [21], unread: [], finishing: true };
  await seedSave(page, { s, sound: false }, 0.98);
  await page.goto("/");
  await expect(page.locator("#parody")).toHaveAttribute("data-id", "notebook");
  await expect
    .poll(async () => (await savedGame(page)).album?.unlocked)
    .toEqual([21, 55]);
  await page.reload();
  await expect(page.locator("#startupLoading")).toHaveCount(0);
  expect((await savedGame(page)).album).toEqual({
    unlocked: [21, 55],
    unread: [55],
  });
});
