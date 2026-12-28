import { openDebug } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { productionURL } from "./ports.ts";

test("デバッグメニューから筐体全体を表示し、そのまま遊んで上部メニューへ戻せる", async ({
  page,
}, info) => {
  await page.goto("/");
  await openDebug(page, "films");
  await page.click("#showWhole");
  const main = page.locator("main");
  const crest = page.locator(".housing .crest");
  await expect(main).toHaveAttribute("data-whole", "");
  await expect(crest).toBeVisible();
  await expect(page.locator("header")).toBeHidden();
  // A CSS URL can point to the development server's HTML fallback.
  for (const [selector, name] of [
    [".housing", "housing"],
    [".housing .pillar", "housing-pillar"],
    [".housing .plume", "housing-plume"],
    [".housing .crest", "housing-crest"],
  ]) {
    const url = await page
      .locator(selector)
      .first()
      .evaluate((element) => {
        const style = getComputedStyle(element);
        const image = element.matches(".housing")
          ? style.backgroundImage
          : style.maskImage;
        return image.slice(5, -2);
      });
    expect(url).toMatch(new RegExp("/posters/" + name + "\\.webp$"));
    await page.evaluate(async (src) => {
      const image = new Image();
      image.src = src;
      await image.decode();
    }, url);
  }
  const box = (await main.boundingBox())!;
  const crown = (await crest.boundingBox())!;
  expect(crown.y).toBeCloseTo(box.y, 0);
  expect(crown.x + crown.width / 2).toBeCloseTo(box.x + box.width / 2, 0);
  await main.screenshot({ path: info.outputPath("whole.png") });

  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
  await page.click("#wholeBack");
  await expect(main).not.toHaveAttribute("data-whole");
  await expect(crest).toHaveCount(0);
  await expect(page.locator("header")).toBeVisible();
  await expect(page.locator(".spinning")).toHaveCount(3);
});

test("本番はパス取得前に筐体全体の操作を表示しない", async ({ page }) => {
  await page.goto(productionURL);
  await expect(page.locator("#showWhole, .crest")).toHaveCount(0);
  await expect(page.locator("main")).not.toHaveAttribute("data-whole", "");
});
