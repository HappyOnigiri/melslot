import { expect, test } from "./fixtures.ts";
import { prizes } from "../src/prizes/catalog.ts";
import { report } from "../tools/settings-report/generate.ts";

test("設定レポートは全商品の画像を内蔵し、検索後も拡大と向きの切替ができる", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.setContent(await report(10));
  await page.getByRole("button", { name: "交換所・カジノ" }).click();
  const cards = page.locator(".catalog button.product");
  await expect(cards).toHaveCount(prizes.length);
  expect(
    await cards.evaluateAll(async (buttons) =>
      Promise.all(
        buttons.map(async (button) => {
          const image = button.querySelector("img");
          if (!image || !image.src.startsWith("data:image/")) return null;
          await image.decode();
          return image.naturalWidth && image.getBoundingClientRect().width
            ? button.getAttribute("data-item")
            : null;
        }),
      ),
    ),
  ).toEqual(prizes.map((p) => p.id));
  const panels = cards.locator(".plate-art span img");
  await expect(panels).toHaveCount(
    prizes.filter((p) => p.kind === "panel").length,
  );
  for (const image of await panels.all()) {
    const bounds = await image.evaluate((img) => {
      const frame = img.parentElement!.getBoundingClientRect();
      const picture = img.getBoundingClientRect();
      return Math.abs(picture.top - frame.top);
    });
    expect(bounds).toBeLessThan(1);
  }
  const plush = prizes.find((p) => p.kind === "plush");
  if (!plush) throw Error("ぬいぐるみがありません");
  await page.getByRole("searchbox").fill(plush.name);
  await page.getByRole("button", { name: plush.name + "を拡大" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(plush.name);
  const views = new Set<string>();
  for (const label of ["正面", "横", "後ろ"]) {
    await dialog.getByRole("button", { name: label, exact: true }).click();
    const image = dialog.locator("img");
    await image.evaluate(async (element: HTMLImageElement) => element.decode());
    views.add((await image.getAttribute("src")) ?? "");
  }
  expect(views.size).toBe(3);
  await dialog.getByRole("button", { name: "閉じる" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("searchbox")).toHaveValue(plush.name);
});

test("スキルと実績を別ページで開きブラウザの戻る操作で復帰する", async ({
  page,
}) => {
  await page.route("https://report.invalid/", async (route) =>
    route.fulfill({
      contentType: "text/html; charset=utf-8",
      body: await report(1),
    }),
  );
  await page.goto("https://report.invalid/#skills");
  await expect(page.locator("#result h2").first()).toContainText("スキル");
  await expect(page.getByRole("heading", { name: "実績アルバム" })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "実績", exact: true }).click();
  await expect(page).toHaveURL(/#achievements$/);
  await expect(page.locator("#result h2")).toHaveText(["実績アルバム"]);
  await page.goBack();
  await expect(page).toHaveURL(/#skills$/);
  await expect(page.locator("#result h2").first()).toContainText("スキル");
});

test("全分類で表内スクロールがなく画面幅に収まる", async ({ page }) => {
  await page.setContent(await report(10));
  await page.getByRole("button", { name: "すべて", exact: true }).click();
  for (const width of [390, 820, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    const issues = await page.evaluate(() => {
      const errors: string[] = [];
      if (document.documentElement.scrollWidth > innerWidth)
        errors.push("ページ幅");
      for (const node of document.querySelectorAll<HTMLElement>(
        "#result,article,article > div,table,thead,tbody,tr,th,td",
      )) {
        const css = getComputedStyle(node);
        if (
          [css.overflowX, css.overflowY].some(
            (v) => v === "scroll" || v === "auto",
          ) ||
          node.scrollWidth > node.clientWidth + 1 ||
          node.scrollHeight > node.clientHeight + 1
        )
          errors.push(node.tagName + " " + node.textContent?.slice(0, 35));
      }
      return errors.slice(0, 5);
    });
    expect(issues, String(width)).toEqual([]);
  }
});
