import { expect, test } from "./fixtures.ts";
import { choose, openDebug } from "./debug.ts";
import { savedGame } from "./save.ts";
import { productionURL } from "./ports.ts";

test("デバッグの所持メダルは入力値を確認して変更し、回転中に書き換えない", async ({
  page,
}) => {
  await page.goto("/");
  await openDebug(page, "run");
  const field = page.locator("#walletAmount");
  const submit = page.locator("#debugWallet button");
  await field.fill("-1");
  await expect(submit).toBeDisabled();
  await expect(page.locator("#walletError")).toBeVisible();
  await page.click("[data-wallet='3300000']");
  await expect(field).toHaveValue("3300000");
  await field.fill("3,456,789");
  await submit.click();
  await page.click("#shopLater");
  await page.reload();
  await expect(page.locator("#coins")).toHaveText("3456789");
  await page.click("#lowerPanel");
  await openDebug(page, "run");
  await expect(field).toBeDisabled();
  await expect(page.locator("#walletBusy")).toBeVisible();
  await openDebug(page, "market");
  await expect(page.locator("#directLobby")).toBeDisabled();
  await expect(page.locator("#stock-ready")).toBeDisabled();
  await expect(page.locator("#marketBusy")).toBeVisible();
});

test("入荷の1点前から実際の購入と店主の案内、全取得、リセットとキャンセルまで試せる", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await openDebug(page, "market");
  await page.click("#stock-before");
  await expect(page.locator("[data-item=ticket]")).toHaveCount(0);
  await page.click("[data-item=nagiMoon]");
  await page.click("#buy");
  await page.click("#commit");
  await expect(page.locator("[data-item=ticket]")).toContainText("新入荷");
  await page.click("[data-item=ticket]");
  await page.click("#buy");
  await page.click("#commit");
  await page.click("#respond");
  await expect(page.locator(".pick").last()).toBeEnabled();
  await page.click("#backPage");
  await page.click("#ok");
  await openDebug(page, "market");
  await page.click("#stock-all");
  await expect(page.locator("#catalog [data-item]")).toHaveCount(36);
  await page.click("#storefront");
  await page.click("[data-item=backstage]");
  await expect(page.locator("#buy")).toBeDisabled();
  await page.click("#dismiss");
  expect((await savedGame(page)).album?.unlocked).toEqual(
    expect.arrayContaining([18, 46]),
  );
  await page.click("#ok");
  await openDebug(page, "market");
  await page.click("#stock-reset");
  await page.click("#keepStock");
  await expect(page.locator("#stockCount")).toHaveText("取得済み 36／36");
  await page.click("#stock-reset");
  await page.click("#applyStock");
  await expect(page.locator("[data-item=nagi]")).toBeVisible();
  await page.click("#ok");
  await page.reload();
  await openDebug(page, "market");
  await expect(page.locator("#stockCount")).toHaveText("取得済み 0／36");
  expect((await savedGame(page)).casino).toBeUndefined();
  await page.click("#stock-ready");
  await expect(page.locator("[data-item=ticket]")).toBeVisible();
  await expect(page.locator("#funds")).toHaveText("3,300,000");
});

test("直接入場と設定確認はローカル版だけ。0時を再現しても離席までは遊べる", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(productionURL);
  await expect(page.locator("#lowerPanel")).toBeVisible();
  await expect(page.locator("#debug-market")).toHaveCount(0);
  await page.goto("/");
  await openDebug(page, "market");
  await page.click("#directLobby");
  await expect(page.locator(".pick:disabled")).toHaveCount(3);
  await page.click("#backPage");
  await page.click("#ok");
  await openDebug(page, "market");
  await choose(page, "debugFloor", 2);
  await page.click("#directHall");
  await expect(page.locator("#sit")).toBeVisible({ timeout: 15000 });
  await expect(page.locator("#shopScreen")).not.toContainText(/設定[1-6]/);
  await page.click('[data-seat="3"]');
  await page.click("#sit");
  await expect(page.locator("#coins")).toHaveText("3000000");
  await expect(page.locator("#stock-reset")).toBeDisabled();
  await expect(page.locator("#seatSettings")).toBeHidden();
  await page.click("#showSettings");
  const revealed = await page.locator("#seatSettings b").allTextContents();
  const { casino } = await savedGame(page);
  expect(revealed).toEqual(
    casino!.floors[2]!.seats.map((z) => "設定" + z.setting),
  );
  await expect(page.locator("#seatSettings [aria-current]")).toContainText(
    revealed[3],
  );
  await page.click("#tab-run");
  await page.click("#tab-market");
  await expect(page.locator("#seatSettings")).toBeHidden();
  await page.click("#forceMidnight");
  await page.reload();
  await expect(page.locator("#rateTag img")).toHaveAttribute(
    "alt",
    "レート ×2000",
  );
  await page.evaluate(() => {
    Math.random = () => 0.98;
  });
  await page.click("#lowerPanel");
  for (const i of [0, 1, 2]) await page.locator(".stops button").nth(i).click();
  await expect(page.locator("#games")).toHaveText("1");
  await page.click("#seatSelect");
  await expect(page.locator(".turnRule")).toHaveText("午前0時の入れ替え");
  await page.click(".reopen");
  await expect(page.locator(".seatRates")).toContainText("10,000G", {
    timeout: 15000,
  });
});

test("残り1Gのまま再読み込みしても次の実遊技で入れ替える", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await openDebug(page, "market");
  await page.click("#directHall");
  await expect(page.locator("#sit")).toBeVisible({ timeout: 15000 });
  await page.click("#sit");
  await openDebug(page, "market");
  await page.click("#nearTurnover");
  await page.click("#seatSelect");
  await expect(page.locator(".seatRates")).toContainText("上限まで1G");
  await page.reload();
  await expect(page.locator(".seatRates")).toContainText("上限まで1G");
  await page.click("#sit");
  await expect(page.locator("#games")).toHaveText("0");
  await page.evaluate(() => {
    Math.random = () => 0.98;
  });
  await page.click("#lowerPanel");
  for (const i of [0, 1, 2]) await page.locator(".stops button").nth(i).click();
  await expect(page.locator(".turnRule")).toHaveText("10,000G 到達");
});

test("退場後は選んだ階だけを直接入れ替え、未入場の階には手を加えない", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await openDebug(page, "market");
  await choose(page, "debugFloor", 1);
  await page.click("#directHall");
  await expect(page.locator("#sit")).toBeVisible({ timeout: 15000 });
  for (const id of ["nearTurnover", "forceMidnight"]) {
    await page.click("#backPage");
    await page.click("#backPage");
    await page.click("#ok");
    await page.click("#" + id);
    if (id === "nearTurnover")
      await expect(page.locator(".seatRates")).toContainText("上限まで1G");
  }
  await expect(page.locator(".turnRule")).toHaveText("午前0時の入れ替え");
  const { casino } = await savedGame(page);
  expect(casino?.floors[0]).toBeNull();
  expect(casino?.floors[2]).toBeNull();
  expect(casino?.floors[1]?.seats).toHaveLength(0);
});
