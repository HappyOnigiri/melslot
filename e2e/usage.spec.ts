import { test, expect, pullLever } from "./fixtures.ts";
import { productionURL } from "./ports.ts";
import { summarize } from "../tools/dashboard/stats.ts";
import { render } from "../tools/dashboard/view.ts";
import type { PlayReport } from "../src/usage/model.ts";

test.use({ serviceWorkers: "block" });

test("開発版は公開版のお知らせを表示し、遊技データは送信しない", async ({
  page,
}) => {
  let requests = 0;
  await page.route("**/api/play", (route) => {
    requests++;
    return route.fulfill({ status: 204 });
  });
  await page.goto("/");
  await page.click("#menu");
  const settings = page.getByRole("tabpanel", { name: "設定" });
  await expect(
    settings.getByRole("heading", { name: "プライバシー" }),
  ).toBeVisible();
  await expect(settings).toContainText("開発版では遊技データを送信しません");
  await expect(settings).not.toContainText("このゲーム専用のID");
  const notice = settings.getByText("匿名で送信します", { exact: false });
  await notice.scrollIntoViewIfNeeded();
  await expect(notice).toBeInViewport();
  await expect(settings.locator("#usage")).toHaveCount(0);
  await page.click("#ok");
  await pullLever(page);
  for (const stop of await page.locator(".stops button").all())
    await stop.click();
  await expect(page.locator("#games")).toHaveText("1");
  expect(
    await page.evaluate(() => localStorage.getItem("melslot.usage.v1")),
  ).toBeNull();
  await page.goto("about:blank");
  expect(requests).toBe(0);
});

test("公開版は匿名で送る内容を案内し、第三停止で初めて送信する", async ({
  page,
}) => {
  const reports: PlayReport[] = [];
  const origins: string[] = [];
  const site = "https://melslot.vercel.app";
  // Serve every request from the local production build or our fake receiver.
  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== site) return route.abort();
    if (url.pathname === "/api/play") {
      origins.push(request.headers().origin);
      reports.push(request.postDataJSON());
      return route.fulfill({ status: 204 });
    }
    if (url.pathname.endsWith(".score")) return route.abort();
    // Firefox forwards the public Host header through route.fetch, which Vite rejects.
    const response = await page.request.get(
      new URL(url.pathname, productionURL).href,
    );
    return route.fulfill({ response });
  });
  await page.goto(site);
  const stops = page.locator(".stops button");
  await pullLever(page);
  await stops.nth(0).click();
  await stops.nth(1).click();
  expect(reports).toHaveLength(0);
  await stops.nth(2).click();
  await expect.poll(() => reports.length).toBe(1);
  expect(origins).toEqual([site]);
  expect(reports[0].prior).toBe(0);
  expect(reports[0].days[0]).toMatchObject({ manual: 1, auto: 0, autoMs: 0 });
  await page.click("#menu");
  const settings = page.getByRole("tabpanel", { name: "設定" });
  await expect(settings).not.toContainText("開発版");
  await expect(settings).toContainText("匿名で送信します");
  await expect(settings).toContainText("お名前やメールアドレスは送りません");
  await expect(settings).not.toContainText("このゲーム専用のID");
  await expect(settings.locator("#usage")).toHaveCount(0);
  await expect(
    settings.getByRole("checkbox", { name: /集計|送信/ }),
  ).toHaveCount(0);
  await page.goto("about:blank");
  await page.unrouteAll({ behavior: "wait" });
});

test("日別の人数とゲーム数を画面幅に合わせて表示する", async ({ page }) => {
  const rows = Array.from({ length: 90 }, (_, i) => ({
    player: "example-" + (i % 9),
    day: 20000 + Math.floor(i / 3),
    prior: 0,
    manual: 10 + i,
    auto: i * 13,
    manualMs: 24000 + i * 100,
    autoMs: i * 4500,
    goals: i % 4,
  }));
  await page.route("**/report*", (route) => {
    const params = new URL(route.request().url()).searchParams;
    const stats = summarize(rows, 20029, Number(params.get("days")) || 30);
    return route.fulfill({
      contentType: "text/html; charset=utf-8",
      body: render(
        stats,
        params.get("metric") === "games" ? "games" : "people",
        Date.now(),
      ),
    });
  });
  await page.goto("/report");
  await expect(page.locator(".bar")).toHaveCount(30);
  await page.getByRole("link", { name: "7日" }).click();
  await page.getByRole("link", { name: "ゲーム数" }).click();
  await expect(page.locator(".bar")).toHaveCount(7);
  await expect(page.locator(".graph .legend")).toContainText("手動");
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 850 });
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await expect(page.locator("header")).toHaveCount(1);
    await page.locator("footer").scrollIntoViewIfNeeded();
    const label = page.getByText("グランドフィナーレ", { exact: true });
    expect(
      await label.evaluate((el) => el.getBoundingClientRect().height),
    ).toBeLessThan(30);
  }
  await page.locator("summary").click();
  await expect(page.locator("tbody tr")).toHaveCount(7);
});
