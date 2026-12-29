import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures.ts";
import { productionURL } from "./ports.ts";
import {
  afterShopIntro,
  afterSkillIntro,
  savedGame,
  seedSave,
} from "./save.ts";
import { addSaveInitScript } from "./save-script.ts";
import { initial } from "../src/engine/game.ts";
import { productionSetting } from "../src/engine/rules.ts";
import { prizes } from "../src/prizes/catalog.ts";
import { exchange } from "../src/prizes/collection.ts";
import { progress } from "../src/skills/progress.ts";
import { admit, sit, unlock } from "../src/casino/floors.ts";
import { settings, localDay } from "../src/casino/rules.ts";
import { key } from "../src/storage.ts";

function wallet(coins: number) {
  const s = initial();
  s.setting = productionSetting;
  s.prizes = afterShopIntro();
  s.coins =
    coins + 300000 + prizes.slice(0, 30).reduce((sum, p) => sum + p.cost, 0);
  s.totalOut = s.coins - 500;
  for (const p of prizes.slice(0, 30)) expect(exchange(s, p.id)).toBe(true);
  return s;
}

function seated(games = 0, coins = 150000, day = localDay()) {
  const s = wallet(150000);
  exchange(s, "ticket");
  const c = unlock(s)!;
  c.floors[0] = {
    day: localDay(),
    seats: settings.map((setting) => ({
      setting,
      history: {
        games: 2000,
        cz: 2,
        hits: 5,
        at: 3,
        low: 0,
        high: 0,
        graph: Array(81).fill(0),
      },
    })),
  };
  admit(s, 0);
  const active = sit(s, 2)!;
  c.floors[0].day = day;
  active.games = games;
  active.coins = coins;
  active.casino!.normal!.totalIn += 150000 - coins;
  const graph = c.floors[0].seats[2].history.graph;
  for (let i = 0; i < Math.floor(games / 25); i++) graph.push(0);
  return active;
}
async function spin(page: Page) {
  await page.click("#lowerPanel");
  for (const i of [0, 1, 2]) await page.locator(".stops button").nth(i).click();
}

test("怪しいチケットの交換、案内の再開、フロア選択、台移動と復元", async ({
  page,
}) => {
  const s = wallet(150000);
  s.games = 600;
  s.skills = { ...afterSkillIntro(), levels: { waitCut: 5, autoPlay: 1 } };
  await page.setViewportSize({ width: 360, height: 665 });
  await addSaveInitScript(
    page,
    (data) => {
      if (!localStorage.getItem(data.key))
        window.testSave.setItem(
          data.key,
          JSON.stringify({ s: data.s, sound: false }),
        );
    },
    { s, key },
  );
  await page.goto(productionURL);
  await page.click("#shop");
  await expect(page.locator("#catalog")).toContainText("300,000");
  await page.click("[data-item=ticket]");
  await expect(page.locator("#prizeDetail")).not.toContainText("カジノ");
  await page.click("#buy");
  await expect(page.locator("#wearNow")).toHaveCount(0);
  await page.click("#commit");
  await expect(page.locator("#respond")).toBeVisible();
  await page.click("#later");
  await page.reload();
  await page.click("#spinFold");
  await expect(page.locator("#spinFold")).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await page.click("#shop");
  await page.getByRole("button", { name: "店主に話しかける" }).click();
  await page.click("#respond");
  await expect(page.locator(".pick")).toHaveCount(3);
  await expect(page.locator(".pick").first()).toBeEnabled();
  await expect(page.locator(".pick").last()).toBeDisabled();
  await expect(page.locator(".pick").last()).toContainText("あと2,850,000枚");
  await page.locator(".pick").first().click();
  await expect(page.locator("[data-seat]")).toHaveCount(6, { timeout: 15000 });
  await page.click('[data-seat="2"]');
  await expect(page.locator("#sit")).toContainText("03番台に座る");

  const floor = (await savedGame(page)).casino!.floors[0]!;
  expect(floor.seats.map((z) => z.setting).sort((a, b) => a - b)).toEqual(
    settings,
  );
  const history = floor.seats[2].history;
  expect(history.games).toBeGreaterThanOrEqual(2000);
  expect(history.games).toBeLessThanOrEqual(8000);
  await page.click("#sit");
  await expect(page.locator("#rateTag img")).toHaveAttribute(
    "alt",
    "レート ×100",
  );
  await expect(page.locator("#skills")).toBeHidden();
  await expect(page.locator("#spinControls")).toBeHidden();
  await page.evaluate(() => {
    Math.random = () => 0.98;
  });
  await page.click("#lowerPanel");
  await expect(page.locator("#coins")).toHaveText("149700");
  await expect(page.locator("#seatSelect")).toBeDisabled();
  await page.reload();
  await expect(page.locator("#coins")).toHaveText("149700");
  await expect(page.locator("#spinControls")).toBeHidden();
  for (const i of [0, 1, 2]) await page.locator(".stops button").nth(i).click();
  const played = await savedGame(page);
  expect(played.games).toBe(1);
  expect(played.coins).toBe(149700 + played.pay * 100);
  await page.click("#seatSelect");
  await expect(page.locator(".seatRates")).toContainText("9,999G");
  await expect(page.locator('[data-seat="2"]')).toContainText(
    (history.games + 1).toLocaleString("ja-JP") + "G",
  );
  await page.click('[data-seat="1"]');
  await page.click("#sit");
  await expect(page.locator("#games")).toHaveText("0");
  await expect(page.locator("#spinControls")).toBeHidden();
  await page.click("#seatSelect");
  await page.reload();
  await expect(page.locator(".seatRates")).toContainText("9,999G");
  await page.click('[data-seat="2"]');
  await page.click("#sit");
  await expect(page.locator("#games")).toHaveText("1");
  await page.click("#seatSelect");
  await page.click("#backPage");
  await expect(page.locator(".pick").first()).toBeDisabled();
  await page.click("#backPage");
  await page.click("#inventory");
  await page.click("[data-item=ticket]");
  await page.click("[data-enter]");
  await expect(page.locator(".quote")).toContainText("…好きなフロアを選んで");
  await page.keyboard.press("Escape");
  await expect(page.locator("#inventory")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.click("#ok");
  await expect(page.locator("#games")).toHaveText(String(s.games));
  await expect(page.locator("#spinFold")).toBeVisible();
  await expect(page.locator("#spinRun")).toBeHidden();
  await page.click("#spinFold");
  await expect(page.locator("#spinRun")).toBeVisible();
  await expect(page.locator("#rateTag")).toBeHidden();
  await expect(page.locator("#coins")).toHaveText(String(played.coins));
});

test("台の準備中に戻って別のフロアに入ると、後から選んだ履歴だけを保存する", async ({
  page,
}) => {
  const s = wallet(3000000);
  exchange(s, "ticket");
  unlock(s);
  await seedSave(page, { s, sound: false }, 0.98);
  await page.goto(productionURL);
  await page.click("#shop");
  await page.click("#enterCasino");
  await expect(page.locator(".pick")).toHaveCount(3);
  await page.evaluate(() => {
    const press = (selector: string) =>
      document.querySelector<HTMLButtonElement>(selector)!.click();
    press('[data-k="0"]');
    press("#backPage");
    press('[data-k="1"]');
  });
  await expect(page.locator("[data-seat]")).toHaveCount(6, { timeout: 15000 });
  const casino = (await savedGame(page)).casino!;
  expect(casino.inside).toBe(1);
  expect(casino.floors[0]).toBeNull();
  expect(casino.floors[1]?.seats).toHaveLength(6);
});

test("旧版で裏カジノ左上のオートボタンを押した後のセーブから遊技を再開できる", async ({
  page,
}) => {
  const s = seated();
  progress(s).autoCompact = true;
  await seedSave(page, { s, sound: false }, 0.98);
  await page.goto(productionURL);
  await expect(page.locator("#seatSelect")).toBeVisible();
  await expect(page.locator("#spinControls")).toBeHidden();
  await expect(page.locator("#coins")).toHaveText("150000");
  await spin(page);
  expect((await savedGame(page)).skills).toBeUndefined();
  await page.reload();
  await expect(page.locator("#games")).toHaveText("1");
  await expect(page.locator("#seatSelect")).toBeVisible();
});

test("0時以降も遊技を続け、離席して初めて入れ替える", async ({ page }) => {
  await seedSave(page, { s: seated(0, 150000, 20200101), sound: false }, 0.98);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(productionURL);
  await spin(page);
  await expect(page.locator("#games")).toHaveText("1");
  await page.click("#seatSelect");
  await expect(page.locator(".turnRule")).toHaveText("午前0時の入れ替え");
  await page.reload();
  await expect(page.locator(".turnBody h3")).toHaveText("台を入れ替えました");
  await page.click(".reopen");
  await expect(page.locator(".seatRates")).toContainText("10,000G", {
    timeout: 15000,
  });
});

test("10,000Gの第3停止で入れ替え、メダルが不足しても裏では借りられない", async ({
  page,
}) => {
  await seedSave(page, { s: seated(9999, 300), sound: false }, 0.98);
  await page.goto(productionURL);
  await spin(page);
  await expect(page.locator(".turnRule")).toHaveText("10,000G 到達");
  await expect(page.locator("#borrow")).toHaveCount(0);
  await page.click("#backPage");
  await expect(page.locator(".pick").first()).toBeDisabled();
});

test("入場後の残高不足では台を移れても、退出後は再入場できない", async ({
  page,
}) => {
  await seedSave(page, { s: seated(0, 300), sound: false }, 0.98);
  await page.goto(productionURL);
  await spin(page);
  await expect(page.locator("#pauseSeat")).toBeVisible();
  await expect(page.locator("#borrow")).toHaveCount(0);
  await page.click("#pauseSeat");
  await expect(page.locator("#sit")).toBeEnabled();
  await page.click("#backPage");
  await expect(page.locator(".pick").first()).toBeDisabled();
  await page.click("#backPage");
  await page.click("#ok");
  await expect(page.locator("#borrow")).toBeVisible();
});

test("台選び中に端末の0時を迎えたらその場で入れ替える", async ({ page }) => {
  const s = seated();
  await page.clock.install({ time: new Date(2027, 1, 3, 23, 59, 0) });
  s.casino!.floors[0]!.day = 20270203;
  await seedSave(page, { s, sound: false }, 0.98);
  await page.goto(productionURL);
  await page.click("#seatSelect");
  await expect(page.locator(".seatHall")).toBeVisible();
  await page.clock.fastForward(62000);
  await expect(page.locator(".turnRule")).toHaveText("午前0時の入れ替え");
});

test("チケットの保存失敗は店主の案内とフロア選択でも伝える", async ({
  page,
}) => {
  await seedSave(page, { s: wallet(3000000), sound: false }, 0.98);
  await page.goto(productionURL);
  await page.click("#shop");
  await page.click("[data-item=ticket]");
  await page.click("#buy");
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("Storage full", "QuotaExceededError");
    };
  });
  await page.click("#commit");
  await expect(page.locator("#respond")).toBeVisible();
  await expect(page.locator("#shopWarning")).toBeVisible();
  await page.click("#respond");
  await expect(page.locator("#shopWarning")).toBeVisible();
  await expect(page.locator(".pick").last()).toBeEnabled();
  await page.reload();
  await expect(page.locator("#coins")).toHaveText("3300000");
});

test("裏で別の景品を交換しても、再読込後の残高と通常台への復帰を保つ", async ({
  page,
}) => {
  await seedSave(page, { s: seated(), sound: false }, 0.98);
  await page.goto(productionURL);
  await page.reload();
  await page.click("#menu");
  await page.click("#payoutTable");
  await expect(page.locator("#payoutBook")).toContainText("表の枚数の100倍");
  await page.click("#settingsTab");
  await page.click("#data");
  await page.click("#openPictures");
  await expect(page.locator("#pictureAlbum")).toContainText("入れ替えまで");
  await expect(page.locator("#pictureAlbum")).not.toContainText("オート");
  await page.click("#ok");
  await page.click("#shop");
  await page.click("[data-item=strategy]");
  await page.click("#buy");
  await page.click("#commit");
  await expect(page.locator("#prizePopup article")).toBeVisible();
  await page.reload();
  await expect(page.locator("#coins")).toHaveText("50000");
  await page.click("#seatSelect");
  await page.click("#backPage");
  await expect(page.locator(".pick").first()).toBeDisabled();
  await page.click("#backPage");
  await page.click("#ok");
  await expect(page.locator("#coins")).toHaveText("50000");
  await page.reload();
  await expect(page.locator("#coins")).toHaveText("50000");
});
