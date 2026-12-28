import { expectedGain, observeTakes, playLog, readyTakes } from "./takes.ts";
import type { Page } from "@playwright/test";
import type { GameState } from "../src/engine/types.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { enterBonus } from "./bonus-entry.ts";
import { test, expect, pullLever } from "./fixtures.ts";
import { forceDetails, forceNext } from "./debug.ts";
import { finishReveal } from "./award-controls.ts";
const guide = ".lcd > .light-guide";
function read(page: Page): Promise<GameState> {
  return page.evaluate(() => {
    const data = window.testSave.getItem("melslot.v3");
    if (!data) throw new Error("保存データがありません");
    return JSON.parse(data).s;
  });
}
async function press(page: Page, keys = "123") {
  await expect(page.locator(".frame[data-reveal]")).toHaveCount(0);
  for (const key of keys) await page.keyboard.press(key);
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.99;
  });
  await page.goto("/");
});

for (const result of ["ready", "failed", "late"] as const)
  test(
    "第2停止の絵が " + result + " でも直前の演奏を保つ",
    async ({ page }) => {
      let release!: () => void;
      const held = new Promise<void>((resolve) => (release = resolve));
      const file = "**/assets/cz-strike.webp";
      await page.route(file, async (route) => {
        await held;
        if (result === "failed") await route.abort();
        else await route.continue();
      });
      try {
        await forceNext(page, "cz");
        await pullLever(page);
        await press(page);
        await forceNext(page, "strong");
        await pullLever(page);
        await finishReveal(page);
        await press(page);
        await forceNext(page, "miss");
        await pullLever(page);
        await press(page, "1");
        const part = page.locator(".performance");
        const beat = part.locator(':scope > img[data-cut="beat"]');
        await expect(beat).toBeVisible();
        await press(page, "2");
        const strike = part.locator(':scope > img[data-cut="strike"]');
        await expect(strike).toHaveAttribute("hidden", "");
        await beat.evaluate(async (node) => {
          await Promise.all(node.getAnimations().map((a) => a.finished));
        });
        await expect(beat).toBeVisible();
        if (result === "late") {
          await press(page, "3");
          await forceNext(page, "strong");
          await pullLever(page);
          await expect(
            part.locator(':scope > img[data-cut="intro"]'),
          ).toBeVisible();
        }
        release();
        if (result === "ready") {
          await expect(strike).toBeVisible();
          await expect(beat).toHaveCount(0);
        } else {
          await expect(strike).toHaveCount(0);
          if (result === "failed") await expect(beat).toBeVisible();
        }
      } finally {
        release();
      }
    },
  );

for (const [kind, prefix, lines] of [
  [
    "cz",
    "cz",
    [
      "リズムを掴め…！",
      "乗れるか…！？",
      "応えられるか…！？",
      "ひとつになれ！！",
    ],
  ],
  [
    "high",
    "high",
    ["火をつけろ…！", "かき鳴らせ！", "応えてみせろ！", "限界を超えろ！！"],
  ],
  [
    "extra",
    "wa",
    ["打ち鳴らせ…！", "響かせろ…！", "呼吸を合わせろ！", "咲き誇れ！！"],
  ],
] as const)
  test(
    kind + " 突入Gは判定なし。各停止で演奏、集中線から次レバーで突破・再挑戦",
    async ({ page }, info) => {
      await observeTakes(page);
      const names =
        kind === "extra"
          ? ["和太鼓", "三味線", "掛け合い", "合奏"]
          : ["ドラム", "ギター", "掛け合い", "ユニゾン"];
      await forceNext(page, kind);
      await pullLever(page);
      await press(page);
      await forceNext(page, "strong");
      await pullLever(page);
      await finishReveal(page);
      await press(page, "1");
      await page.reload();
      await readyTakes(page);
      await press(page, "23");
      await expect(page.locator("#awardArt")).toContainText(
        kind === "extra" ? "和楽器セッション" : "セッションチャレンジ",
      );
      await expect(page.locator("#awardArt > img")).toHaveAttribute(
        "src",
        new RegExp(prefix + "-entry[.]webp$"),
      );
      await page
        .locator(".lcd")
        .screenshot({ path: info.outputPath("entry.png") });
      expect((await read(page)).left).toBe(8);
      await forceNext(page, "miss");
      await pullLever(page);
      const part = page.locator(".performance");
      const cut = part.locator(":scope > img").last();
      const current = part.locator("[data-current]");
      const answer = part.locator(".session-answer");
      await expect(current).toHaveText(names[0]);
      await expect(cut).toHaveAttribute("data-cut", "intro");
      await expect(part.locator("b")).toHaveCount(0);
      await press(page, "1");
      await expect(cut).toHaveAttribute("data-cut", "beat");
      await press(page, "2");
      await expect(cut).toHaveAttribute("data-cut", "strike");
      await press(page, "3");
      await expect(part.locator(".focus-lines")).toBeVisible();
      await expect(part.locator("b")).toHaveText(lines[0]);
      await expect(answer).toHaveCount(0);
      await forceNext(page, "strong");
      for (const [n, photo] of [
        "strike",
        "bend",
        "groove",
        "finale",
      ].entries()) {
        const name = names[n],
          line = lines[n];
        await pullLever(page);
        await expect(current).toHaveText(name);
        await expect(part.locator("[data-lit]")).toHaveCount(n);
        await expect(part.locator("b")).toHaveCount(0);
        await expect(answer).toHaveText(n ? "突破！" : "もう一度！");
        if (n < 2) {
          await answer.evaluate((el) => {
            for (const a of el.getAnimations({ subtree: true })) {
              a.pause();
              a.currentTime = 420;
            }
          });
          const takes = await playLog(page);
          const rewinds = takes.filter((t) => t.key === "sessionRewind");
          // A line is spoken over the song of the session.
          for (const { key, gain } of takes)
            if (key === "dialogue" || key === "hotDialogue")
              expect(gain).toBeCloseTo(expectedGain(key) * 2.5, 5);
          // Reloading the third stop starts a new page and an empty audio log.
          expect(rewinds).toHaveLength(n === 0 ? 1 : 0);
          if (n) await expect(answer.locator(".split")).toHaveCount(2);
          else
            expect(
              await answer
                .locator("img")
                .evaluateAll((imgs) => imgs.map((img) => img.dataset.cut)),
            ).toEqual(["strike", "beat", "intro"]);
          await page
            .locator(".lcd")
            .screenshot({ path: info.outputPath("hit" + n + ".png") });
        }
        await press(page, "1");
        await expect(answer).toHaveCount(0);
        await press(page, "2");
        if (n === 1) await page.reload();
        await expect(cut).toHaveAttribute("data-cut", photo);
        await expect(current).toHaveText(name);
        await expect(page.locator("#sessionLamp")).toHaveCount(0);
        await press(page, "3");
        await expect(part.locator("b")).toHaveText(line);
        await expect(part.locator(".focus-lines")).toBeVisible();
        await page.reload();
        await expect(part.locator("b")).toHaveText(line);
        await expect(part.locator(".focus-lines")).toBeVisible();
        await expect(answer).toHaveCount(0);
        await page
          .locator(".lcd")
          .screenshot({ path: info.outputPath("stage" + n + ".png") });
      }
      await expect(page.locator("#sessionLamp")).toHaveCount(0);
      await pullLever(page);
      await expect(page.locator("#sessionLamp")).toHaveCount(0);
      await expect(page.locator(guide)).toHaveAttribute("data-tone", "rainbow");
      expect((await read(page)).positions).toEqual([7, 2, 7]);
      await expect(page.locator(".bar-cut")).toHaveCount(0);
      await finishReveal(page);
      await expect(page.locator("#awardArt small")).toHaveText(
        "セッション成功",
      );
      await expect(page.locator("#awardArt strong")).toHaveText(
        kind === "extra" ? "上位ライブRUSH確定" : "ボーナス確定",
      );
      await expect(page.locator("#awardArt > img")).toHaveAttribute(
        "src",
        new RegExp(prefix + "-win[.]webp$"),
      );
      await page.reload();
      await expect(page.locator("#awardArt small")).toHaveText(
        "セッション成功",
      );
      await expect(page.locator("#awardArt .session-success")).toBeVisible();
      await page
        .locator(".lcd")
        .screenshot({ path: info.outputPath("win.png") });
    },
  );
for (const kind of ["cz", "high", "extra"]) {
  test(kind + " 最終Gの失敗は次のレバーで告知", async ({ page }) => {
    await forceDetails(page, kind, { result: "fail" });
    await pullLever(page);
    await press(page);
    await expect(page.locator("#sessionLamp")).toHaveCount(0);
    await pullLever(page);
    await expect(page.locator("#failure")).toHaveAttribute("data-kind", kind);
    if (kind === "cz")
      expect(
        await page
          .locator("#failure")
          .evaluate((el) => getComputedStyle(el, "::before").backgroundImage),
      ).toContain("cz-miss.webp");
    await press(page);
  });
}
for (const result of ["now", "auto"]) {
  test("和楽器 合奏突破 " + result, async ({ page }) => {
    test.setTimeout(60000);
    await forceDetails(
      page,
      "extra",
      result === "auto"
        ? { result, part: "3", role: "middleCherry" }
        : { result },
    );
    await pullLever(page);
    await press(page);

    if (result === "auto")
      for (let i = 1; i <= 5; i++) {
        await expect(page.locator("#lowerPanel")).toHaveAttribute(
          "data-action",
          /^(start|replay)$/,
          { timeout: 12000 },
        );
        if (i < 5) {
          await pullLever(page);
          await press(page);
        }
      }
    await pullLever(page);
    await expect(page.locator("#sessionLamp")).toHaveCount(0);
    if (result === "auto") {
      await expect(page.locator(".light-guide")).toBeVisible();
      await expect(page.locator("#parody[data-outgoing]")).toHaveAttribute(
        "data-turn",
        "5",
      );
    }
    await finishReveal(page);
    await expect(page.locator("#awardArt")).toContainText(
      result === "auto" ? "ボーナス確定" : "上位ライブRUSH",
    );
    await press(page);
    expect((await read(page)).left).toBe(result === "auto" ? 10 : 50);
  });
}
test("BONUSの期待演出からレバーでセッション柄を揃える", async ({ page }) => {
  await forceNext(page, "judge");
  await page.click("#lowerPanel");
  await press(page);
  await expect(page.locator("#suspense")).toHaveText("つながるか…!?");
  await expect(page.locator(guide)).toHaveCount(0);
  await page.click("#lowerPanel");
  await expect(page.locator(guide + " .guide-burst")).toHaveCount(1);
  await expect(page.locator(guide)).toHaveCount(0);
  await expect(page.locator("#awardArt")).toContainText("ボーナス確定");
  await press(page);
  // Continue from a paying red single, after LIVE JUDGE has decided it.
  const bonus = enterBonus(initial(), "bonus");
  expect(start(bonus, "common", () => 0.99)).toBe(true);
  for (const i of [0, 1, 2]) expect(stop(bonus, i)).toBe(true);
  await page.evaluate((state) => {
    const saved = JSON.parse(window.testSave.getItem("melslot.v3") ?? "{}");
    window.testSave.setItem(
      "melslot.v3",
      JSON.stringify({ levels: {}, sound: false, ...saved, s: state }),
    );
  }, bonus);
  await page.reload();

  for (const reduced of [false, true]) {
    await forceDetails(page, "cz", { result: "now", game: "2" });
    await page.click("#lowerPanel");
    await press(page);
    // Forcing a new contest interrupts the current bonus. Only its
    // payout result may appear before the next accepted lever.
    const result = page.locator("#bonusResult");
    await page.keyboard.press("b");
    await expect(result).toBeVisible();
    await expect(result).toHaveAttribute(
      "data-kind",
      reduced ? "opening" : "bonus",
    );
    await expect(result).toHaveText(/^\s*TOTAL[0-9,]+枚$/);
    await expect(page.locator("#suspense")).toBeHidden();
    await expect(page.locator("#awardArt")).toBeHidden();
    await page.click("#lowerPanel");
    await finishReveal(page);
    await expect(result).toBeHidden();
    await expect(page.locator("#awardArt strong")).toHaveText("ボーナス確定");
    await expect(page.locator(".spinning")).toHaveCount(3);
    await press(page);
  }
});

test("突入画に説明を重ねず、リール左下にSESSIONランプを置かない", async ({
  page,
}) => {
  const lamp = page.locator("#sessionLamp");
  await forceNext(page, "cz");
  await pullLever(page);
  await press(page);
  await forceNext(page, "miss");
  await pullLever(page);
  await expect(page.locator(guide)).toHaveAttribute("data-tone", "cyan");
  await expect(lamp).toHaveCount(0);
  await finishReveal(page);
  await expect(page.locator("#awardArt")).not.toContainText("ランプ");
  await press(page);
  await expect(lamp).toHaveCount(0);
});

test("和楽器成功後の準備中はナビなし1Gで、復元後の次レバーから上位ST", async ({
  page,
}) => {
  await forceDetails(page, "extra", { result: "prepare", role: "miss" });
  await pullLever(page);
  await press(page);
  expect((await read(page)).intervalNet).toBeNull();
  await forceNext(page, "redBell");
  await pullLever(page);
  await finishReveal(page);
  const caption = page.locator("#awardArt .award-caption");
  await expect(caption).toHaveText("準備中");
  await expect(page.locator(".stops button[data-nav]")).toHaveCount(0);
  await press(page, "1");
  await page.reload();
  await expect(caption).toBeVisible();
  await expect(page.locator("#awardArt strong")).toHaveText(
    "上位ライブRUSH確定",
  );
  await press(page, "23");
  expect(await read(page)).toMatchObject({
    intervalNet: null,
    left: 0,
    finales: 0,
  });
  await pullLever(page);
  expect(await read(page)).toMatchObject({
    intervalNet: 0,
    mode: "rush",
    upper: true,
    left: 50,
    finales: 0,
  });
});
