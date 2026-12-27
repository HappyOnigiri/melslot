import { expect, test } from "./fixtures.ts";
import { openDebug } from "./debug.ts";

for (const [width, height] of [
  [1366, 768],
  [1024, 768],
  [320, 568],
] as const)
  test(`回転中も全タブの操作位置を保つ ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await openDebug(page, "run");
    const positions = () =>
      page.evaluate(() => {
        const result: Record<string, number[][]> = {};
        for (const tab of document.querySelectorAll<HTMLButtonElement>(
          ".debug-tabs button",
        )) {
          tab.click();
          const pane = document.getElementById(
            tab.getAttribute("aria-controls")!,
          )!;
          result[tab.id] = [
            tab,
            ...pane.querySelectorAll("button, input, select"),
          ]
            .filter((el) => el.getClientRects().length)
            .map((el) => {
              const { x, y } = el.getBoundingClientRect();
              return [x, y];
            });
        }
        return result;
      });
    const idle = await positions();
    await page.evaluate(() => document.getElementById("resetState")!.click());
    await openDebug(page, "run");
    await expect(page.locator("#undoRow")).toBeVisible();
    const tabs = () =>
      page
        .getByRole("tab")
        .evaluateAll((buttons) =>
          buttons.map((button) => button.getBoundingClientRect().y),
        );
    const beforeLever = await tabs();
    if (await page.locator("#debugClose").isVisible())
      await page.click("#debugClose");
    await page.click("#lowerPanel");
    await openDebug(page, "run");
    await expect(page.locator("#walletBusy")).toBeVisible();
    await expect(page.locator("#undoRow")).toBeHidden();
    expect(await tabs()).toEqual(beforeLever);
    expect(await positions()).toEqual(idle);
  });
