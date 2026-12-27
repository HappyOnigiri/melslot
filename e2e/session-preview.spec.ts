import { test, expect, createSave } from "./fixtures.ts";
import { openDebug } from "./debug.ts";
for (const [kind, title] of [
  ["opening", "ボーナス確定"],
  ["upper", "上位ライブRUSH"],
  ["high", "ボーナス確定"],
  ["legend", "DUAL DRIVE"],
]) {
  test("SESSION試写 " + kind, async ({ page }) => {
    await page.goto("/");
    await createSave(page);
    const saved = () =>
      page.evaluate(() => window.testSave.getItem("melslot.v3"));
    const before = await saved();
    await openDebug(page, "films");
    // Stop on the award, before the next automatic lever ends the rehearsal.
    const now = Date.now();
    await page.clock.install({ time: now });
    await page.clock.pauseAt(now + 1000);
    await page.click('[data-session-preview="' + kind + '"]');
    const guide = page.locator(".light-guide");
    const award = page.locator("#awardArt");
    await expect
      .poll(
        async () => {
          await page.clock.runFor(100);
          return guide.isVisible();
        },
        { timeout: 10000, intervals: [25] },
      )
      .toBe(true);
    await expect(page.locator("#sessionLamp")).toHaveCount(0);
    await expect
      .poll(
        async () => {
          await page.clock.runFor(100);
          return award.textContent();
        },
        { timeout: 8000, intervals: [25] },
      )
      .toContain(title);
    await openDebug(page, "films");
    await page.click("#endPreview");
    await expect(page.locator(".frame[data-bar]")).toHaveCount(0);
    expect(await saved()).toBe(before);
  });
}
