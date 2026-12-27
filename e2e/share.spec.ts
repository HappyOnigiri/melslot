import { openDebug } from "./debug.ts";
import { test, expect } from "./fixtures.ts";
import { afterSkillIntro, seedSave } from "./save.ts";
import { initial, start } from "../src/engine/game.ts";
import { chooseTalk } from "../src/talk-draw.ts";

test("デバッグで投稿本文を保存し、再読み込み後もXに渡す。自動生成に戻せる", async ({
  page,
}) => {
  await seedSave(page, { s: initial(), sound: false }, 0.98);
  await page.goto("/");
  await openDebug(page, "run");
  await page.click("#editPost");
  await expect(page.locator("#postText")).toHaveValue(
    /^スロットめるちゃもで遊んだよ！/,
  );
  await page.fill("#postText", "  ");
  await expect(page.locator("#applyPost")).toBeDisabled();
  const custom = "テスト & <text>\n#投稿";
  await page.fill("#postText", custom);
  await page.click("#applyPost");
  await page.reload();
  await page.click("#menu");
  await page.click("#shareTicket");
  await expect(page.locator("#shareText")).toHaveText(custom);
  const url = new URL((await page.locator("#shareX").getAttribute("href"))!);
  expect(url.searchParams.get("text")).toBe(custom);
  await page.click("#shareClose");
  await openDebug(page, "run");
  await page.click("#editPost");
  await expect(page.locator("#postText")).toHaveValue(custom);
  await page.click("#resetPost");
  await page.click("#menu");
  await page.click("#shareTicket");
  await expect(page.locator("#shareText")).toContainText("総回転数");
});

test("第3停止後に液晶で1000Gを一度だけ祝い、投稿には収支に応じたひと言を添える", async ({
  page,
}) => {
  const s = initial({ place: "walk", remaining: 40, pending: false });
  s.games = 999;
  s.skills = afterSkillIntro();
  s.talks = { last: 998, recent: [] };
  expect(start(s, "miss", () => 0.98)).toBeTruthy();
  await seedSave(page, { s, sound: false }, 0.98);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const prompt = page.locator(".lcd #sharePrompt");
  await page.click("#lowerPanel");
  await page.click("#lowerPanel");
  await expect(prompt).toBeHidden();
  await page.click("#lowerPanel");
  await expect(prompt).toContainText("すごーい！1000G達成！");
  await expect(prompt).toHaveCSS("opacity", "1");
  await prompt.click();
  const text = await page.locator("#shareText").innerText();
  expect(text).toContain("総回転数　1,000G");
  expect(text).not.toContain("達成");
  expect(text).toMatch(/^スロットめるちゃもで遊んだよ！/);
  expect(text).toMatch(/(メル|ナギ)「.+」\n\n#スロットめるちゃも$/);
  const url = new URL((await page.locator("#shareX").getAttribute("href"))!);
  expect(url.origin + url.pathname).toBe("https://x.com/intent/tweet");
  expect([...url.searchParams]).toEqual([["text", text]]);
  await expect(page.locator("#shareSave")).toBeVisible();
  await page.click("#shareClose");
  await page.click("#lowerPanel");
  await expect(prompt).toBeHidden();
  await page.reload();
  await expect(page.locator("#games")).toHaveText("1,000");
  await expect(prompt).toBeHidden();
});
for (const positive of [true, false])
  test(
    "設定の先頭のチケットから10桁の収支をPNGに保存 " + (positive ? "+" : "-"),
    async ({ page }) => {
      const s = initial();
      s.games = 9_999_999_999;
      s.skills = afterSkillIntro();
      s.totalIn = 10_000_000_000;
      s.totalOut = positive ? 19_999_999_999 : 1;
      if (positive)
        s.prizes = {
          owned: ["ticket"],
          paid: { ticket: 300000 },
          spent: 300000,
          equipped: {},
        };
      await seedSave(page, { s, sound: false }, 0.98);
      await page.setViewportSize({ width: 320, height: 568 });
      await page.goto("/");
      await page.click("#menu");
      const ticket = page.locator("#settingsTabPanel > :first-child");
      await expect(ticket).toHaveAttribute("id", "shareTicket");
      await expect(ticket).toContainText(
        (positive ? "+" : "-") + "9,999,999,999枚",
      );
      await ticket.click();
      await expect(page.locator("#shareText")).toContainText(
        "総回転数　9,999,999,999G",
      );
      await expect(page.locator("#shareText")).toContainText(
        "累計収支　" + (positive ? "+" : "-") + "9,999,999,999枚",
      );
      const image = page.locator("#shareImage");
      await expect(image).toBeVisible();
      await expect(image).toHaveJSProperty("naturalWidth", 1200);
      await expect(image).toHaveJSProperty("naturalHeight", 675);
      const moon = await image.evaluate((el: HTMLImageElement) => {
        const ctx = document.createElement("canvas").getContext("2d")!;
        ctx.drawImage(el, -1120, -63);
        const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
        return r > 240 && g > 180 && b < 200;
      });
      expect(moon).toBe(positive);
      const download = page.waitForEvent("download");
      await page.click("#shareSave");
      const png = await download;
      expect(png.suggestedFilename()).toBe("melslot-9999999999G.png");
      expect(await png.failure()).toBeNull();
      await page.click("#shareBack");
      await expect(ticket).toBeFocused();
    },
  );

test("表示待ちの100万Gは復元後1回のみ。150万Gを飛ばして200万Gで再表示", async ({
  page,
}) => {
  const s = initial();
  s.games = 1000000;
  s.pendingShare = s.games;
  s.skills = afterSkillIntro();
  await seedSave(page, { s, sound: false }, 0.98);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  const prompt = page.locator("#sharePrompt");
  await expect(prompt).toBeVisible();
  await expect(prompt).toContainText("100万G！遊んでくれてありがと！");
  await page.reload();
  await expect(page.locator("#menu")).toBeVisible();
  await expect(prompt).toBeHidden();
  for (const g of [1500000, 2000000]) {
    await openDebug(page, "run");
    await page.click("#addGames");
    await page.fill("#gameAmount", "500000");
    await page.click("#applyGames");
    await expect(page.locator("#games")).toHaveText(g.toLocaleString("ja-JP"));
    if (g === 1500000) await expect(prompt).toBeHidden();
    else {
      await expect(prompt).toBeVisible();
      await expect(prompt).toContainText("200万G！やったねっ！");
    }
  }
});

test("会話の返事を遮らず、次に液晶が空くまで節目を引き継ぐ", async ({
  page,
}) => {
  const s = initial({ place: "walk", remaining: 40, pending: false });
  s.games = 999;
  s.skills = afterSkillIntro();
  expect(start(s, "miss", () => 0.98)).toBeTruthy();
  chooseTalk(s, () => 0);
  expect(s.spin?.talk).toBeDefined();
  s.talks = { last: 999, recent: [] };
  await seedSave(page, { s, sound: false }, 0.98);
  await page.goto("/");
  const prompt = page.locator("#sharePrompt");
  for (let i = 0; i < 3; i++) await page.click("#lowerPanel");
  await expect(page.locator(".lyric")).not.toBeEmpty();
  await expect(prompt).toBeHidden();
  await page.reload();
  await expect(page.locator(".lyric")).not.toBeEmpty();
  await expect(prompt).toBeHidden();
  for (let i = 0; i < 4; i++) await page.click("#lowerPanel");
  await expect(page.locator("#games")).toHaveText("1,001");
  await expect(prompt).toBeVisible();
  await expect(prompt).toContainText("すごーい！1000G達成！");
});
