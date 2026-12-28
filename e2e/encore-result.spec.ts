import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import { score } from "../src/share/score.ts";
import { openLive } from "../src/engine/results.ts";
import type { GameState } from "../src/engine/types.ts";
import { expect, fixQuestionRoll, test } from "./fixtures.ts";
import { curtains } from "../src/premiere.ts";
import { pressScene } from "./debug.ts";
import { afterSkillIntro, savedGame as saved } from "./save.ts";

const tours = [
  {
    tier: 0,
    style: "home",
    chain: 0,
    paid: 105,
    camera: "camera",
  },
  {
    tier: 1,
    style: "snapshot",
    chain: 3,
    paid: 1573,
    camera: "snapshot",
  },
  {
    tier: 2,
    style: "sunrise",
    chain: 8,
    paid: 1940,
    camera: "dawn",
  },
];
function lastReel(
  { tier, chain, paid }: (typeof tours)[number],
  role: "miss" | "replay" = "miss",
  setting: GameState["setting"] = 1,
  first: 0 | 1 = 0,
) {
  const s = initial();
  Object.assign(s, {
    setting,
    games: 200,
    totalIn: 600,
    skills: afterSkillIntro(),
    best: 120,
    at: 3,
    mode: "rush",
    phase: role === "replay" ? "intro" : "st",
    left: 1,
    upper: tier === 2,
    chain,
  });
  openLive(s);
  s.games += 99;
  s.totalIn += 270;
  s.best = Math.max(s.best, paid);
  s.totalOut = s.earned = paid;
  expect(start(s, role, () => 0.98)).toBe(true);
  stop(s, first);
  stop(s, 2);
  return s;
}

async function load(page: Page, game: GameState) {
  await page.evaluate((s) => {
    window.testSave.setItem(
      "melslot.v3",
      JSON.stringify({ s, levels: {}, sound: false }),
    );
  }, game);
  await page.reload({ waitUntil: "domcontentloaded" });
}

function fitCard(card: HTMLElement) {
  for (const animation of card.getAnimations({ subtree: true }))
    animation.finish();
  const frame = card.getBoundingClientRect();
  const visible = Array.from(card.children)
    .filter(
      (el) =>
        el.getClientRects().length &&
        getComputedStyle(el).visibility === "visible" &&
        el.id !== "tourStill",
    )
    .map((el) => ({ name: el.id, rect: el.getBoundingClientRect() }));
  // Firefox computes bottom from top + height, rounding the adjacent edge
  // independently. Keep detecting overlaps of one layout unit (1/60 px).
  const epsilon = 0.01;
  const problems: string[] = [];
  for (const [index, { name, rect: r }] of visible.entries()) {
    if (
      r.left < frame.left ||
      r.right > frame.right ||
      r.top < frame.top ||
      r.bottom > frame.bottom
    )
      problems.push(name + " clipped");
    for (const item of visible.slice(index + 1)) {
      const b = item.rect;
      if (
        r.left < b.right - epsilon &&
        r.right > b.left + epsilon &&
        r.top < b.bottom - epsilon &&
        r.bottom > b.top + epsilon
      )
        problems.push(name + " / " + item.name);
    }
  }
  return problems;
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
});

for (const tour of tours) {
  test(
    tour.style + "の終幕は一枚絵とTOTALで実際の獲得枚数を表示する",
    async ({ page }, info) => {
      await page.setViewportSize({ width: 320, height: 568 });
      await load(page, lastReel(tour));
      const result = page.locator("#recap");
      await expect(result).toBeHidden();
      await page.keyboard.press("2");
      await expect(result).toBeHidden();
      await page.click("#lowerPanel");
      await expect(page.locator(".spinning")).toHaveCount(0);
      await expect(result).toHaveAttribute("data-tier", String(tour.tier));
      await expect(result).toHaveAttribute("data-arrival", "");
      await expect(page.locator("#bonusResult")).toBeHidden();
      await expect(result.locator(":scope > :visible")).toHaveCount(3);
      await expect(result.locator(":scope > :visible").nth(0)).toHaveAttribute(
        "id",
        "tourStill",
      );
      await expect(result.locator(":scope > :visible").nth(1)).toHaveAttribute(
        "id",
        "tourTotal",
      );
      await expect(result.locator(":scope > :visible").nth(2)).toHaveAttribute(
        "id",
        "tourValue",
      );
      await expect(result.locator("#tourTotal")).toHaveText("TOTAL");
      const image = page.locator("#tourStill img[data-ready]");
      await expect(image).toHaveAttribute("data-shot", "live-" + tour.style);
      await expect(image).toHaveCSS("animation-name", "tour-" + tour.camera);
      const number = String(tour.paid);
      await expect(page.locator("#tourValue")).toHaveText(number + " 枚");
      const unit = page.locator("#tourValue span:last-child");
      await expect(unit).not.toHaveCSS("font-family", /Dela/);
      await expect(unit).toHaveCSS("font-weight", "700");
      await expect(unit).toHaveCSS("text-shadow", "none");
      await expect(unit).toHaveCSS("transform", "none");
      await expect(page.locator("#tourValue")).toHaveCSS("transform", "none");
      await expect(page.locator("#tourValue")).toHaveAttribute(
        "aria-label",
        "TOTAL " + number + " 枚",
      );
      const digits = await page
        .locator("#tourValue [data-figure]")
        .evaluateAll((els) =>
          els.map((el) => ({
            delay: parseFloat(getComputedStyle(el).animationDelay),
            name: getComputedStyle(el).animationName,
            text: el.textContent,
          })),
        );
      expect(digits.map((d) => d.text).join("")).toBe(number);
      expect(digits).toHaveLength(String(tour.paid).length);
      for (const [i, digit] of digits.entries()) {
        expect(digit.name).toBe("tour-digit");
        if (i) expect(digit.delay).toBeGreaterThan(digits[i - 1].delay);
      }
      await page.evaluate(() => document.fonts.ready);
      for (const [width, height] of [
        [320, 568],
        [390, 844],
        [460, 914],
        [1440, 900],
      ]) {
        await page.setViewportSize({ width, height });
        expect(await result.evaluate(fitCard), String(width)).toEqual([]);
        if (width === 320 || width === 390)
          await page.locator(".lcd").screenshot({
            path: info.outputPath("tour-" + tour.style + "-" + width + ".png"),
          });
      }
      const figures = (await saved(page)).lives[0];
      expect(figures).toMatchObject({
        end: 300,
        games: 100,
        chain: tour.chain,
        paid: tour.paid,
        net: tour.paid - 273,
      });
      await page.reload();
      await expect(result).not.toHaveAttribute("data-arrival", "");
      await expect(result.locator("#tourTotal")).toBeVisible();
      await expect(page.locator("#tourValue")).toHaveText(number + " 枚");
      await expect(page.locator("#tourValue [data-figure]").first()).toHaveCSS(
        "animation-name",
        "none",
      );
      expect((await saved(page)).lives[0]).toEqual(figures);
    },
  );
}

test("終演の成績は液晶のタップ・メニュー・BET・再読込で消えず、次のレバーで閉じる", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const state = lastReel(tours[1]);
  await load(page, state);
  await page.keyboard.press("2");
  await page.keyboard.press("b");
  const card = page.locator("#recap");
  const checkResult = async () => {
    await expect(card.locator("button, [role=button], [tabindex]")).toHaveCount(
      0,
    );
    await expect(card.locator("#tourStill img[data-ready]")).toBeVisible();
    await expect(card.locator("#tourValue")).toBeVisible();
    await expect(card.locator("#tourValue")).toHaveText("1573 枚");
  };
  await checkResult();
  const before = await saved(page);
  // The lower-right corner used to have an oversized invisible touch target.
  const corner = await card.evaluate((el) => {
    const { left, top, width, height } = el.getBoundingClientRect();
    const x = width * 0.88;
    const y = height * 0.92;
    return {
      x,
      y,
      intercepted: el.contains(document.elementFromPoint(left + x, top + y)),
    };
  });
  expect(corner.intercepted).toBe(false);
  const lcd = page.locator(".lcd");
  await lcd.click({ position: { x: 135, y: 35 } });
  await checkResult();
  await lcd.click({ position: { x: corner.x, y: corner.y } });
  await checkResult();
  expect(await saved(page)).toEqual(before);
  await page.click("#menu");
  await page.click("#ok");
  await checkResult();
  await page.keyboard.press("b");
  expect((await saved(page)).bet).toBe(true);
  await checkResult();
  await page.reload();
  await checkResult();
  await page.click("#lever");
  await expect(card).toBeHidden();
  await expect(page.locator(".spinning")).toHaveCount(3);
  expect((await saved(page)).lives).toEqual(before.lives);
});

test("一枚絵と獲得枚数を表示し、大きな枚数にも対応する", async ({ page }) => {
  const s = lastReel(tours[2]);
  await load(page, s);
  await page.keyboard.press("2");
  await page.click("#lowerPanel");
  await expect(page.locator("#tourStill img[data-ready]")).toBeVisible();
  await expect(page.locator("#recap button")).toHaveCount(0);
  await expect(page.locator("#tourValue")).toHaveText("1940 枚");
  const game = await saved(page);
  const max = Number.MAX_SAFE_INTEGER;
  Object.assign(game.lives[0], {
    paid: max,
    net: -max,
    games: max,
    chain: max,
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await load(page, game);
  await expect(page.locator("#tourStill img[data-ready]")).toBeVisible();
  await expect(page.locator("#recap button")).toHaveCount(0);
  await expect(page.locator("#tourValue")).toHaveText(max + " 枚");
  expect(await page.locator("#recap").evaluate(fitCard)).toEqual([]);
  game.lives[0].curtain = "chalk";
  await load(page, game);
  await expect(page.locator("#tourStill [data-ready]")).toHaveAttribute(
    "data-curtain",
    "chalk",
  );
  await expect(page.locator("#sharePhoto")).toHaveAttribute("data-crowded", "");
  await expect(page.locator("#sharePhoto")).toBeHidden();
  await expect(page.locator("#tourValue")).toHaveText(max + " 枚");
  await page.click("#menu");
  await expect(page.locator("#shareTicket")).toBeVisible();
});

test("終幕の一枚が遅れても金額は見え、次ゲームで画像が届いても前の絵は出ない", async ({
  page,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((yes) => {
    release = yes;
  });
  const url = /live-home[.]webp$/;
  const asked = page.waitForRequest(url);
  await page.route(url, async (route) => {
    await gate;
    await route.abort();
  });
  try {
    await load(page, lastReel(tours[0]));
    await asked;
    await page.keyboard.press("2");
    await page.click("#lowerPanel");
    await expect(page.locator("#tourValue")).toHaveText("105 枚");
    await expect(page.locator("#tourValue")).toBeVisible();
    await expect(page.locator("#tourStill img[data-ready]")).toHaveCount(0);
    await page.keyboard.press("Space");
    await expect(page.locator(".spinning")).toHaveCount(3);
  } finally {
    release();
  }
  await page.waitForLoadState();
  await expect(page.locator("#tourStill img")).toHaveCount(0);
  await expect(page.locator("#recap")).toBeHidden();
});

test("押し順の注意と記念フォトは通常絵でも確定絵でも重ならない", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await fixQuestionRoll(page, 0.01);
  for (const setting of [1, 6] as const) {
    await load(page, lastReel(tours[0], "miss", setting, 1));
    await page.keyboard.press("1");
    await page.click("#lowerPanel");
    const warning = page.locator("#leftFirst");
    const photo = page.locator("#sharePhoto");
    await expect(warning).toBeVisible();
    await expect(photo).toHaveCSS("opacity", "1");
    await expect(photo).toBeVisible();
    const box = (await photo.boundingBox())!;
    expect(box.x + box.width).toBeLessThan((await warning.boundingBox())!.x);
  }
});

test("終演の記念フォトだけに今回の獲得枚数を添え、1000Gの案内は持ち越す", async ({
  page,
}) => {
  const s = lastReel(tours[1]);
  s.games = 999;
  await load(page, s);
  const photo = page.locator("#sharePhoto");
  await page.keyboard.press("2");
  await expect(photo).toBeHidden();
  await page.click("#lowerPanel");
  await expect(page.locator("#tourValue")).toHaveText("1573 枚");
  await expect(photo).toHaveCSS("animation-delay", "0.8s");
  await expect(photo.locator("canvas")).toBeVisible();
  await expect(page.locator("#sharePrompt")).toBeHidden();
  const after = await saved(page);
  expect(after.pendingShare).toBe(1000);
  const plain = score(after).text;
  const text = plain.replace("\n", "\nライブRUSHで1,573枚獲得！\n");
  await photo.click();
  await expect(page.locator("#shareText")).toHaveText(text);
  const url = new URL((await page.locator("#shareX").getAttribute("href"))!);
  expect(url.searchParams.get("text")).toBe(text);
  await expect(page.locator("#shareImage")).toHaveJSProperty(
    "naturalWidth",
    1200,
  );
  await page.click("#shareClose");
  await page.click("#menu");
  await page.click("#shareTicket");
  await expect(page.locator("#shareText")).toHaveText(plain);
  await page.click("#shareClose");
  await page.reload();
  await expect(photo).toHaveCSS("animation-name", "none");
  await photo.click();
  await expect(page.locator("#shareText")).toHaveText(text);
  await page.click("#shareClose");
  expect((await saved(page)).shareVoice).toEqual(after.shareVoice);
  await page.click("#lowerPanel");
  await expect(photo).toBeHidden();
  await expect(page.locator(".spinning")).toHaveCount(3);
});

test("X投稿のひと言はライブのTOTAL表示で更新し、再表示や復元では保持する", async ({
  page,
}) => {
  const s = lastReel(tours[0]);
  const first = score(s).line;
  await load(page, s);
  await page.keyboard.press("2");
  await expect(page.locator("#lowerPanel")).toHaveAttribute(
    "data-action",
    "bet",
  );
  await expect(page.locator("#recap")).toBeHidden();
  expect((await saved(page)).shareVoice).toEqual(s.shareVoice);
  await page.click("#lowerPanel");
  await expect(page.locator("#tourValue")).toHaveText("105 枚");
  const after = await saved(page);
  expect(after.shareVoice).not.toEqual(s.shareVoice);
  const result = score(after);
  expect(result.line).not.toEqual(first);
  for (let i = 0; i < 2; i++) {
    await page.click("#menu");
    await page.click("#shareTicket");
    await expect(page.locator("#shareText")).toHaveText(result.text);
    await expect(page.locator("#shareImage")).toBeVisible();
    await page.click("#shareClose");
    if (!i) await page.reload();
    await expect(page.locator("#recap")).toBeVisible();
    expect((await saved(page)).shareVoice).toEqual(after.shareVoice);
  }
});

test("リプレイで終演したときは無料でリザルトを表示し、次のタップで回る", async ({
  page,
}) => {
  await load(page, lastReel(tours[0], "replay"));
  await page.keyboard.press("2");
  const { coins, games, totalIn } = await saved(page);
  const control = page.locator("#lowerPanel");
  await expect(control).toHaveAttribute("data-action", "bet");
  await control.click();
  await expect(page.locator("#recap")).toBeVisible();
  expect(await saved(page)).toMatchObject({
    coins,
    games,
    totalIn,
    bet: false,
    replay: true,
    spin: null,
  });
  await page.reload();
  await expect(page.locator("#recap")).toBeVisible();
  await expect(control).toHaveAttribute("data-action", "replay");
  await control.click();
  await expect(page.locator("#recap")).toBeHidden();
  await expect(page.locator(".spinning")).toHaveCount(3);
  expect(await saved(page)).toMatchObject({
    coins,
    games,
    totalIn,
    bet: false,
    replay: false,
  });
});

for (const [tier, id, roll] of [
  [0, "parade", 0.01],
  [1, "toys", 0.07],
  [2, "chalk", 0.11],
] as const)
  test(
    "終演は確定絵1枚と払出を最初から表示し、復元時は光らない " + id,
    async ({ page }, info) => {
      await page.setViewportSize({ width: 320, height: 700 });
      await fixQuestionRoll(page, roll);
      await load(page, lastReel(tours[tier], "miss", 6));
      await page.keyboard.press("2");
      await expect(page.locator("#recap")).toBeHidden();
      expect((await saved(page)).pictures).toBeUndefined();
      await page.reload();
      await page.click("#lowerPanel");
      const layer = page.locator("#tourStill [data-curtain][data-ready]");
      const photo = page.locator("#tourStill img");
      const glow = () =>
        layer.evaluate((el) => getComputedStyle(el, "::after").animationName);
      await expect(photo).toHaveCount(1);
      await expect(photo).toHaveAttribute(
        "src",
        "./" + curtains[id].art + ".webp",
      );
      await expect(layer).toHaveAttribute("data-curtain", id);
      await expect(layer).toHaveCSS("animation-name", "none");
      await expect(layer).toHaveCSS("opacity", "1");
      expect(await glow()).toBe("curtain-glow");
      const share = page.locator("#sharePhoto");
      await expect(share).toHaveCSS("animation-delay", "1.2s");
      await expect(share).toHaveCSS("opacity", "1");
      await expect(share).toBeVisible();
      const box = (await share.boundingBox())!;
      const value = (await page.locator("#tourValue").boundingBox())!;
      if (id === "parade") expect(box.y + box.height).toBeLessThan(value.y);
      else expect(box.x).toBeGreaterThan(value.x + value.width);
      await expect(page.locator("#tourValue")).toHaveText(
        tours[tier].paid + " 枚",
      );
      expect(await page.locator("#recap").evaluate(fitCard)).toEqual([]);
      await page
        .locator(".lcd")
        .screenshot({ path: info.outputPath(id + ".png") });
      await page.reload();
      await expect(photo).toHaveCount(1);
      await expect(layer).toHaveAttribute("data-curtain", id);
      expect(await glow()).toBe("none");
      await expect(share).toHaveCSS("animation-name", "none");
      await expect(share).toBeVisible();
      await page.click("#menu");
      await page.click("#data");
      await page.click("#openPictures");
      await expect(page.locator("#pictureAlbum summary")).toContainText(
        curtains[id].hint,
      );
      await page.click("#ok");
      await page.click("#lowerPanel");
      await expect(page.locator("#recap")).toBeHidden();
      expect((await saved(page)).pictures?.counts).toEqual({ [id]: 1 });
    },
  );

test("確定絵の到着を待つ間もTOTALが見え、通常絵は挟まない", async ({
  page,
}) => {
  await fixQuestionRoll(page, 0.01);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/assets/live-parade.webp", async (route) => {
    await gate;
    await route.continue();
  });
  const photo = page.locator("#tourStill img");
  try {
    await load(page, lastReel(tours[0], "miss", 6));
    await page.keyboard.press("2");
    await page.click("#lowerPanel");
    await expect(page.locator("#tourValue")).toHaveText("105 枚");
    await expect(page.locator("#tourValue")).toBeVisible();
    await expect(photo).toHaveCount(1);
    await expect(photo).toHaveAttribute("src", /live-parade[.]webp$/);
    await expect(photo).toBeHidden();
    await expect(page.locator("#sharePhoto")).toBeHidden();
  } finally {
    release();
  }
  await expect(photo).toBeVisible();
  await expect(photo).toHaveAttribute("src", /live-parade[.]webp$/);
});

test("終演の確定絵を取得できなかったときだけ通常絵で続行する", async ({
  page,
}) => {
  await fixQuestionRoll(page, 0.07);
  await page.route("**/assets/live-toys.webp", (route) => route.abort());
  await load(page, lastReel(tours[1], "miss", 6));
  await page.keyboard.press("2");
  await page.click("#lowerPanel");
  await expect(page.locator("#tourStill img[data-ready]")).toHaveAttribute(
    "data-shot",
    "live-snapshot",
  );
  await expect(page.locator("#tourValue")).toHaveText("1573 枚");
  expect((await saved(page)).pictures?.counts).toEqual({ toys: 1 });
});

test("STの終演予約を再読み込みしても指定した絵が出る", async ({ page }) => {
  await pressScene(page, "curtain-chalk");
  await page.reload();
  await page.click("#lowerPanel");
  for (const key of "123") await page.keyboard.press(key);
  await page.click("#lowerPanel");
  await expect(
    page.locator("#tourStill [data-curtain][data-ready]"),
  ).toHaveAttribute("data-curtain", "chalk");
});
