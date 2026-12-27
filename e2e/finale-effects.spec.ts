import type { Page } from "@playwright/test";
import { forceNext, openDebug, toggleAuto } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { observeTakes, playLog, readyTakes } from "./takes.ts";
import { visibility } from "./visibility.ts";

const game = (page: Page) =>
  page.evaluate(() => JSON.parse(window.testSave.getItem("melslot.v3")!).s);
const takes = async (page: Page, key: string) =>
  (await playLog(page)).filter((take) => take.key === key);

// The finale film rolls through its five games. Each
// lever and payout keeps its cue instead of being cut by the next repaint.
async function lasting(page: Page, key: string, count: number) {
  await expect.poll(async () => (await takes(page, key)).length).toBe(count);
  await page.waitForTimeout(300);
  expect((await takes(page, key)).at(-1)!.stop).toBeUndefined();
}

test("フィナーレ中は押し順とナビ音を出さず、レア小役のびっくりナビと入賞演出を残す", async ({
  page,
}) => {
  test.setTimeout(90000);
  await observeTakes(page);
  await page.goto("/");
  await readyTakes(page);
  await forceNext(page, "finale");
  await openDebug(page, "run");
  await page.selectOption("#autoPause", "premium");
  await toggleAuto(page);
  const film = page.locator(".lcd>video");
  const order = page.locator("#bonusOrder");
  await expect(page.locator("#auto")).toHaveAttribute("aria-pressed", "false");
  for (const role of ["redBell", "blueBell"]) {
    await forceNext(page, role);
    await page.click("#lowerPanel");
    await expect(film).toBeVisible({ timeout: 6000 });
    await expect(order).toBeHidden();
    await expect(page.locator(".stops button[data-nav]")).toHaveCount(0);
    await expect.poll(async () => (await game(page)).spin?.nav).toBeNull();
    expect((await game(page)).mode).toBe("finale");
    for (const key of "123") await page.keyboard.press(key);
    await expect.poll(async () => (await game(page)).spin).toBeNull();
    expect((await game(page)).pay).toBe(1);
    expect(await takes(page, "navLever")).toHaveLength(0);
    expect(await takes(page, "orderBell")).toHaveLength(0);
  }

  await forceNext(page, "chance");
  await page.click("#lowerPanel");
  await expect(order).toHaveAttribute("data-rare", "");
  await lasting(page, "rareNav", 1);
  for (const key of "123") await page.keyboard.press(key);
  await expect(page.locator("#reels [data-flashing]")).toHaveCount(3);
  await lasting(page, "session", 1);

  // Leaving the page still silences the cabinet while the film is held.
  await visibility(page, true);
  expect((await takes(page, "session")).at(-1)!.stop).toBeDefined();
});
