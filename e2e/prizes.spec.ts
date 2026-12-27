import type { Page } from "@playwright/test";
import { initial, start, stop } from "../src/engine/game.ts";
import { productionSetting } from "../src/engine/rules.ts";
import type { GameState } from "../src/engine/types.ts";
import { prizes, type PrizeId } from "../src/prizes/catalog.ts";
import { exchange, suggestedSlot } from "../src/prizes/collection.ts";
import { forceNext, openDebug } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { productionURL } from "./ports.ts";
import { afterShopIntro, savedGame, seedSave } from "./save.ts";

function wallet(coins: number, loan = 0): GameState {
  return {
    ...initial(),
    setting: productionSetting,
    coins,
    loan,
    totalOut: Math.max(0, coins - 500 - loan),
    totalIn: Math.max(0, 500 + loan - coins),
  };
}
async function open(page: Page, s: GameState, url = productionURL) {
  await seedSave(page, { s, sound: false }, 0.98);
  await page.goto(url);
}
async function choose(page: Page, id: PrizeId) {
  await page.click(`[data-item="${id}"]`);
  await page.click("#buy");
}
const shelf = (page: Page) =>
  page
    .locator("#catalog [data-item]")
    .evaluateAll((cards) => cards.map((c) => c.getAttribute("data-item")));

test("第3停止で初めて1,000枚に到達。案内中は遊技を止め、続きから再開して一度だけ解放する", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const s = wallet(988, 500);
  expect(start(s, "common", () => 0.98)).toBe(true);
  for (const i of [0, 1]) expect(stop(s, i)).toBe(true);
  await open(page, s, "/");
  const key = page.locator("#shop");
  await expect(page.locator("#coins")).toHaveText("985");
  await expect(key).toBeHidden();
  await expect(page.locator("#shopIntro")).toHaveCount(0);
  await page.keyboard.press("3");
  const intro = page.getByRole("dialog", { name: "景品交換所オープン！" });
  await expect(intro).toContainText("メダルで景品を交換しよう");
  await expect(intro).not.toContainText(/1,?000|達成|次へ/);
  await expect(intro.getByRole("button", { name: "交換所へ" })).toBeVisible();
  await expect(intro.getByRole("button", { name: "遊技に戻る" })).toBeVisible();
  await expect(key).toBeVisible();
  for (const k of ["Escape", "b"]) await page.keyboard.press(k);
  await expect(intro).toBeVisible();
  expect(await savedGame(page)).toMatchObject({
    coins: 1000,
    bet: false,
    prizes: { tutorial: "welcome" },
  });
  await page.reload();
  await expect(intro).toContainText("メダルで景品を交換しよう");
  await page.click("#shopLater");
  await expect(intro).toHaveCount(0);
  await page.reload();
  await key.click();
  await expect(page.locator("#funds")).toHaveText("1,000");
  await expect(page.locator("#catalog button")).toHaveCount(3);
  expect(await shelf(page)).toEqual(["nagi", "walk", "melPlush"]);
  await choose(page, "melPlush");
  await page.click("#commit");
  await page.click("#ok");
  await expect(page.locator("#borrow")).toBeVisible();
  await page.click("#borrow");
  await expect(page.locator("#coins")).toHaveText("500");
  await expect(key).toBeVisible();
  expect(await savedGame(page)).toMatchObject({
    loan: 1000,
    prizes: { owned: ["melPlush"], spent: 1000 },
  });
});

test("従来のセーブから交換所へ進む。確認と取り消し、今回の新入荷、借入と着け替えを本番セーブで確認", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, wallet(2250, 500));
  await page.click("#shopEnter");
  await expect(page.locator("#funds")).toHaveText("2,250");
  await choose(page, "nagi");
  await expect(page.locator(".receipt")).toContainText("1,650");
  await page.click("#cancel");
  expect((await savedGame(page)).coins).toBe(2250);
  await page.click("#buy");
  await page.uncheck("#wearNow");
  await page.click("#commit");
  await expect(page.locator("#funds")).toHaveText("1,650");
  expect(await shelf(page)).toEqual(["walk", "melPlush", "mel"]);
  const stamp = page.locator("#catalog .new");
  await expect(stamp).toHaveText("新入荷");
  await page.click("#inventory");
  await page.click("[data-item=nagi]");
  await page.click("#prizeDetail [data-slot=badgeRight]");
  await page.keyboard.press("Escape");
  await page.click("#storefront");
  await expect(stamp).toBeVisible();
  await page.click("#ok");
  await expect(
    page.locator("#decorations [data-slot=badgeRight]"),
  ).toBeVisible();
  await page.click("#shop");
  await expect(stamp).toHaveCount(0);
  await page.reload();
  await expect(page.locator("#shop")).toBeVisible();
  await expect(page.locator("#shopIntro")).toHaveCount(0);
  await expect(page.locator("#coins")).toHaveText("1650");
  expect(await savedGame(page)).toMatchObject({
    loan: 500,
    prizes: { owned: ["nagi"], spent: 600, equipped: { badgeRight: "nagi" } },
  });
});

test("両方のぬいぐるみを置き、左右を交換。公式設定資料を拡大して持ちものから再読する", async ({
  page,
}) => {
  const s = wallet(500000);
  s.prizes = afterShopIntro();
  for (const p of prizes.slice(0, 5))
    expect(exchange(s, p.id, suggestedSlot(s.prizes.equipped, p))).toBe(true);
  await open(page, s);
  await page.click("#shop");
  await page.click("[data-item=nagiPlush]");
  await page.click("#expand");
  await page.click("[data-view=back]");
  await expect(page.locator("#prizePopup img")).toHaveAttribute(
    "src",
    /nagiPlush-back.webp/,
  );
  await page.keyboard.press("Escape");
  await page.click("#buy");
  await expect(page.locator("input[value=plushRight]")).toBeChecked();
  await page.click("#commit");
  for (const p of prizes.slice(6, 16)) {
    await choose(page, p.id);
    await page.click("#commit");
    if (p.kind === "photo") await page.click("#readClose");
  }
  for (const id of ["melDrum", "duo", "nagiGuitar", "sakura"] as const) {
    await choose(page, id);
    await page.click("#wearNow");
    await page.click("#commit");
  }
  await expect(page.locator("[data-item=guide]")).toContainText("43,000");
  await choose(page, "guide");
  await page.click("#commit");
  const image = page.locator("#referenceView img");
  await expect(image).toHaveJSProperty("naturalWidth", 3000);
  await page.click("[data-focus=nagi]");
  await expect(page.locator("#scaleText")).toHaveText("2倍");
  await page.keyboard.press("+");
  await expect(page.locator("#scaleText")).toHaveText("2倍");
  await expect(page.locator("#more")).toBeDisabled();
  await page.click("#readClose");
  await page.click("#inventory");
  await page.click("[data-item=guide]");
  await expect(page.locator("#scaleText")).toHaveText("1倍");
  await page.click("#readClose");
  await page.click("[data-item=nagiPlush]");
  await page.click("#prizeDetail [data-slot=plush]");
  await page.click("#ok");
  await page.reload();
  for (const [where, id] of [
    ["plush", "nagiPlush"],
    ["plushRight", "melPlush"],
  ]) {
    await expect(
      page.locator(`#decorations [data-slot="${where}"]`),
    ).toHaveAttribute("data-placed", id);
  }
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
});

test("景品とスキルが同時に解放されても案内は重ならず、選択した画面に進む", async ({
  page,
}) => {
  const s = wallet(1000);
  s.games = 200;
  s.at = 1;
  await open(page, s);
  await page.click("#shopEnter");
  await expect(page.locator("#shopScreen")).toBeVisible();
  await page.click("#ok");
  await expect(page.locator("#skillIntro")).toBeVisible();
  await page.click("#skillOpen");
  await expect(page.locator("#skillTree")).toBeVisible();
  await page.click("#ok");
  await expect(page.locator("#panel")).toBeHidden();
});

test("横画面でパネル全体を確認でき、保存失敗時は交換所内に警告を残す", async ({
  page,
}) => {
  const s = wallet(7000);
  s.prizes = afterShopIntro();
  await page.setViewportSize({ width: 568, height: 320 });
  await open(page, s);
  await page.click("#shop");
  await page.click("[data-item=walk]");
  await page.click("#expand");
  const art = page.locator("#prizePopup .plate-art");
  const box = await art.boundingBox();
  const frame = await page.locator(".large-stage").boundingBox();
  expect(box!.y).toBeGreaterThanOrEqual(frame!.y);
  expect(box!.y + box!.height).toBeLessThanOrEqual(frame!.y + frame!.height);
  await page.click("#popupClose");
  await page.setViewportSize({ width: 320, height: 568 });
  await page.click("#buy");
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("Storage full", "QuotaExceededError");
    };
  });
  await page.click("#commit");
  await expect(page.locator("#shopWarning")).toBeVisible();
  await expect(page.locator("#funds")).toHaveText("6,200");
  await page.click("#inventory");
  await page.click("[data-item=walk]");
  await page.click("#prizeDetail [data-slot=panel]");
  await expect(page.locator("#shopWarning")).toBeVisible();
  expect((await savedGame(page)).coins).toBe(7000);
  await page.reload();
  await expect(page.locator("#coins")).toHaveText("7000");
});

test("フィナーレ中に1,000枚を超えても映像は中断せず、未完了の案内を残す", async ({
  page,
}) => {
  const s = wallet(999);
  expect(start(s, "finale", () => 0.98)).toBe(true);
  for (const i of [0, 1, 2]) expect(stop(s, i)).toBe(true);
  await open(page, s, "/");
  await forceNext(page, "common");
  await page.click("#lowerPanel");
  const film = page.locator(".lcd>video");
  await expect(film).toBeVisible();
  for (const i of [0, 1, 2]) await page.locator(".stops button").nth(i).click();
  await expect(film).toBeVisible();
  await expect(page.locator("#shopIntro")).toHaveCount(0);
  expect(await savedGame(page)).toMatchObject({
    coins: 1008,
    prizes: { tutorial: "welcome" },
  });
  await openDebug(page, "films");
  await expect(page.locator("#previewShop")).toBeDisabled();
  await expect(page.locator("#shopPreviewWait")).toBeVisible();
  await expect(film).toBeVisible();
  await page.reload();
  await expect(page.locator("#shopIntro")).toBeVisible();
  await page.click("#shopLater");
  await openDebug(page, "films");
  await expect(page.locator("#previewShop")).toBeEnabled();
  await expect(page.locator("#shopPreviewWait")).toBeHidden();
});

test("最後の入荷後も交換所を閉じるまで新入荷を残し、める＆ナギのフィギュアで全36点がそろう。再読もできる", async ({
  page,
}) => {
  const s = wallet(15313650);
  s.prizes = afterShopIntro();
  for (const p of prizes.slice(0, 27)) expect(exchange(s, p.id)).toBe(true);
  await open(page, s);
  await page.click("#shop");
  for (const id of ["sentaiRabbit", "encore", "sentaiPigeon"] as const) {
    await choose(page, id);
    await page.click("#commit");
    const arrival = {
      sentaiRabbit: "nagiMoon",
      encore: "strategy",
      sentaiPigeon: "ticket",
    }[id];
    await expect(page.locator(`[data-item=${arrival}] .new`)).toBeVisible();
  }
  await expect(page.locator("[data-item=nagiMoon]")).toContainText("94,000");
  await choose(page, "nagiMoon");
  await page.click("#commit");
  await expect(page.locator("[data-item=nagiStatue] .new")).toBeVisible();
  await page.setViewportSize({ width: 320, height: 568 });
  await choose(page, "strategy");
  await expect(page.locator("#slotText")).toHaveText(
    "設定判別に役立つ情報をまとめた冊子です。",
  );
  await page.click("#commit");
  await expect(page.locator("#prizeTitle")).toHaveText("非公式攻略情報");
  await page.click("#readClose");
  await expect(page.locator("[data-item=melStatue] .new")).toBeVisible();
  await choose(page, "ticket");
  await page.click("#commit");
  await page.reload();
  await page.click("#shop");
  expect(await shelf(page)).toEqual(["nagiStatue", "melStatue", "rainbowDuo"]);
  for (const [id, price] of [
    ["nagiStatue", "1,000,000"],
    ["melStatue", "3,000,000"],
  ] as const) {
    await expect(page.locator(`[data-item=${id}]`)).toContainText(price);
    await page.click(`[data-item=${id}]`);
    await page.click("#expand");
    for (const angle of ["side", "back"]) {
      await page.click(`[data-view=${angle}]`);
      const image = page.locator("#prizePopup img");
      await expect(image).toHaveAttribute(
        "src",
        new RegExp(`${id}-${angle}\\.webp$`),
      );
      await expect(image).toHaveJSProperty("naturalWidth", 720);
    }
    await page.keyboard.press("Escape");
    await page.click("#buy");
    if (id === "nagiStatue") await page.click("input[value=plushRight]");
    await page.click("#commit");
    if (id === "nagiStatue") {
      expect(await shelf(page)).toEqual([
        "melStatue",
        "rainbowDuo",
        "backstage",
      ]);
      await expect(page.locator("[data-item=backstage] .new")).toBeVisible();
      await page.click("[data-item=backstage]");
      await expect(page.locator("#buy")).toBeDisabled();
      await expect(page.locator("#prizeDetail")).toContainText("全実績解放");
      await page.click("#dismiss");
    }
  }
  await choose(page, "rainbowDuo");
  await expect(page.locator("#prizePopup .price")).toContainText("10,000,000");
  await page.click("#commit");
  expect(await shelf(page)).toEqual(["backstage"]);
  await page.click("[data-item=backstage]");
  await expect(page.locator("#buy")).toBeDisabled();
  await expect(page.locator("#funds")).toHaveText("14,500");
  await page.reload();
  await expect(page.locator("#frontDecoration img")).toHaveJSProperty(
    "naturalWidth",
    675,
  );
  await page.click("#lowerPanel");
  await expect(page.locator(".spinning")).toHaveCount(3);
  for (const button of await page.locator(".stops button").all())
    await button.click();
  await expect(page.locator(".spinning")).toHaveCount(0);
  for (const id of ["nagiStatue", "melStatue"]) {
    await expect(
      page.locator(`#decorations [data-placed=${id}] img`),
    ).toHaveJSProperty("naturalWidth", 720);
  }
  await page.click("#shop");
  await page.click("#inventory");
  await expect(page.locator("#catalog button")).toHaveCount(36);
  await page.click("[data-item=rainbowDuo]");
  await page.click("#prizeDetail [data-slot=front]");
  await page.click("#ok");
  await expect(page.locator("#frontDecoration img")).toHaveCount(0);
  await page.click("#shop");
  await page.click("#inventory");
  await page.setViewportSize({ width: 320, height: 568 });
  const fundsAfterSpin = await page.locator("#funds").innerText();
  await page.click("[data-item=strategy]");
  const book = page.locator("#prizePopup article");
  await expect(book.locator("img")).toHaveCount(9);
  await book.getByText("夢の構図").click();
  await expect(book.locator("td")).toHaveText([
    "0.2%",
    "0.3%",
    "0.5%",
    "2%",
    "3%",
    "4%",
  ]);
  const illustration = book.getByRole("button", { name: "拡大" });
  const originalWidth = await illustration
    .locator("img")
    .evaluate((img) => img.clientWidth);
  await illustration.click();
  await expect(page.locator(".full-picture img")).not.toHaveJSProperty(
    "naturalWidth",
    0,
  );
  const picture = page.locator(".full-picture");
  for (const size of [
    { width: 320, height: 568 },
    { width: 1024, height: 768 },
  ]) {
    await page.setViewportSize(size);
    expect(
      await picture.locator("img").evaluate((img) => img.clientWidth),
    ).toBeLessThanOrEqual(originalWidth * 2);
    await expect
      .poll(() =>
        picture.evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth &&
            el.scrollHeight <= el.clientHeight,
        ),
      )
      .toBe(true);
  }
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 320, height: 568 });
  await page.click("#contents");
  await book.getByText("ボーナス確定の出現率").click();
  await expect(book.locator("table")).toHaveCount(2);
  await page.click("#nextPage");
  await expect(book.locator("tbody tr").last().locator("td")).toHaveText([
    "88%",
    "6%",
    "3%",
    "3%",
  ]);
  expect(await book.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await expect(page.locator("#nextPage")).toBeDisabled();
  await page.click("#readClose");
  await expect(page.locator("#funds")).toHaveText(fundsAfterSpin);
});

test("横向きのノッチとホームバーを避けて公式設定資料の操作ボタンを表示する", async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== "chromium",
    "Chrome の安全領域エミュレーションを使用",
  );
  const s = wallet(500000);
  s.prizes = afterShopIntro();
  for (const p of prizes.slice(0, 21)) expect(exchange(s, p.id)).toBe(true);
  await open(page, s);
  await page.click("#shop");
  await page.click("#inventory");
  await page.click("[data-item=guide]");
  await expect(page.locator("#readClose")).toBeVisible();
  const session = await page.context().newCDPSession(page);
  for (const [width, height, right, left] of [
    [852, 393, 0, 59],
    [667, 375, 34, 34],
  ]) {
    await page.setViewportSize({ width, height });
    await session.send("Emulation.setSafeAreaInsetsOverride", {
      insets: { top: 0, right, bottom: 21, left },
    });
    await expect
      .poll(() =>
        page.locator("#prizePopup button").evaluateAll(
          (buttons, box) =>
            buttons.every((b) => {
              const r = b.getBoundingClientRect();
              return (
                r.left >= box.left &&
                r.right <= box.width - box.right &&
                r.bottom <= box.height - 21
              );
            }),
          { width, height, right, left },
        ),
      )
      .toBe(true);
  }
});

test("試写タブから交換所の解放を繰り返し、回転途中で景品を交換しても元の台に戻る", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, wallet(500), "/");
  await page.keyboard.press("Space");
  await page.keyboard.press("1");
  const before = await savedGame(page);
  expect(before.spin?.stopped).toEqual([0]);
  const intro = page.getByRole("dialog", { name: "景品交換所オープン！" });
  for (const enter of [false, true]) {
    await openDebug(page, "films");
    await expect(page.locator("#debug-run")).not.toContainText(
      "そのほかの試写",
    );
    const section = page
      .locator("#debug-films section")
      .filter({ hasText: "そのほかの試写" });
    await expect(section.getByRole("button")).toHaveCount(5);
    await section.getByRole("button", { name: "景品交換所の解放" }).click();
    await expect(intro).toContainText("持ちもの");
    await expect(intro).not.toContainText(/1,?000|達成|次へ/);
    if (enter) {
      await page.click("#shopEnter");
      await expect(page.locator("#shopScreen .bar")).toContainText("試写中");
      await expect(page.locator("#funds")).toHaveText("1,000");
      await choose(page, "walk");
      await page.click("#commit");
      await expect(page.locator("#funds")).toHaveText("200");
      await page.click("#ok");
    } else await page.click("#shopLater");
    await expect(page.locator("#panel")).toBeHidden();
    await expect(page.locator("#shop")).toBeHidden();
    await expect(page.locator("#coins")).toHaveText(String(before.coins));
    expect(await savedGame(page)).toEqual(before);
  }
  for (const key of "23") await page.keyboard.press(key);
  expect((await savedGame(page)).games).toBe(1);
});

test("解放済みでも試写は初期の品ぞろえで始まり、実際の景品と残高を保つ", async ({
  page,
}) => {
  const s = wallet(2600);
  s.prizes = afterShopIntro();
  expect(exchange(s, "nagi", "badge")).toBe(true);
  await open(page, s, "/");
  const before = await savedGame(page);
  await openDebug(page, "films");
  await page.click("#previewShop");
  await page.click("#shopEnter");
  await expect(page.locator("#funds")).toHaveText("1,000");
  expect(await shelf(page)).toEqual(["nagi", "walk", "melPlush"]);
  await page.click("#ok");
  await page.click("#shop");
  await expect(page.locator("#funds")).toHaveText("2,000");
  expect(await shelf(page)).toEqual(["walk", "melPlush", "mel"]);
  await page.click("#ok");
  await expect(page.locator('#decorations [data-slot="badge"]')).toBeVisible();
  expect(await savedGame(page)).toEqual(before);
});

test("旧版の案内2ページ目からも解放条件を出さず、縦横どちらも1画面に収める", async ({
  page,
}) => {
  const s = wallet(1000);
  s.prizes = { ...afterShopIntro(), tutorial: "decorate" };
  await open(page, s);
  const intro = page.getByRole("dialog", { name: "景品交換所オープン！" });
  await expect(intro).toContainText("持ちもの");
  await expect(intro).not.toContainText(/1,?000|達成|次へ/);
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [375, 480],
    [320, 320],
    [844, 390],
    [568, 320],
  ]) {
    await page.setViewportSize({ width, height });
    const bounds = await intro.evaluate((el) => [
      el.scrollHeight - el.clientHeight,
      el.scrollWidth - el.clientWidth,
    ]);
    expect(Math.max(...bounds), width + "x" + height).toBeLessThanOrEqual(1);
  }
  await page.click("#shopEnter");
  await expect(page.locator("#funds")).toHaveText("1,000");
});

test("オフショットは交換前は封筒で隠れ、交換後に拡大でき、再読み込み後も持ちものから開ける", async ({
  page,
}) => {
  const s = wallet(50000);
  s.prizes = afterShopIntro();
  for (const item of prizes.slice(0, 12))
    if (item.kind !== "photo") expect(exchange(s, item.id)).toBe(true);
  await open(page, s);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click("#shop");
  for (const [id, price] of [
    ["nagiPhoto", 3000],
    ["melPhoto", 5500],
  ] as const) {
    const card = page.locator(`[data-item="${id}"]`);
    const sealed = new RegExp(id + "-sealed\\.svg$");
    await expect(card.locator("img")).toHaveAttribute("src", sealed);
    await expect(card.locator("img")).toHaveJSProperty("naturalWidth", 288);
    await card.click();
    await expect(page.locator("#prizeDetail img")).toHaveAttribute(
      "src",
      sealed,
    );
    await expect(page.locator("#prizeDetail")).toContainText("封蝋");
    await page.click("#expand");
    await expect(page.locator("#prizePopup img")).toHaveAttribute(
      "src",
      sealed,
    );
    await expect(page.locator("#prizePopup")).toContainText("封蝋");
    await page.click("#popupClose");
    await page.click("#buy");
    await expect(page.locator("#prizePopup img")).toHaveAttribute(
      "src",
      sealed,
    );
    await expect(page.locator("#wearNow")).toHaveCount(0);
    await page.click("#commit");
    const img = page.locator("#referenceView img");
    await expect(img).toHaveJSProperty("naturalWidth", 2688);
    await expect(img).toHaveJSProperty("naturalHeight", 1512);
    await page.click("#more");
    await expect(page.locator("#scaleText")).toHaveText("1.5倍");
    await page.click("#more");
    await expect(page.locator("#scaleText")).toHaveText("2倍");
    await expect(page.locator("#more")).toBeDisabled();
    await page.click("#readClose");
    s.coins -= price;
    await expect(page.locator("#funds")).toHaveText(
      s.coins.toLocaleString("ja-JP"),
    );
  }
  await page.reload();
  await page.click("#shop");
  await page.click("#inventory");
  for (const id of ["nagiPhoto", "melPhoto"]) {
    const card = page.locator(`[data-item="${id}"]`);
    await expect(card.locator("img")).toHaveAttribute(
      "src",
      new RegExp(id + "\\.webp$"),
    );
    await card.click();
    await expect(page.locator("#referenceView img")).toHaveAttribute(
      "src",
      new RegExp(id + "-full.webp$"),
    );
    await page.click("#readClose");
  }
});
