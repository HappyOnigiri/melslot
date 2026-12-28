import { test, expect } from "./fixtures.ts";
import { finishReveal, pauseAwardClock } from "./award-controls.ts";
import { initial } from "../src/engine/game.ts";
import { setSkills } from "../src/debug/skills.ts";
import { useFlag } from "../src/skills/progress.ts";
import {
  afterShopIntro,
  afterSkillIntro,
  savedGame,
  seedSave,
} from "./save.ts";
import { openDebug } from "./debug.ts";
import { productionURL } from "./ports.ts";
import { key as primaryKey } from "../src/storage.ts";

test("直撃スキルはレバーオンで確定画面を出し、停止後も問いを挟まない", async ({
  page,
}) => {
  const s = initial();
  s.games = 900;
  setSkills(s, true);
  expect(useFlag(s, "flagRed7")).toBe(true);
  await pauseAwardClock(page);
  await seedSave(page, { s, sound: false }, 0.98);
  await page.goto("/");
  await page.keyboard.press("Space");
  const suspense = page.locator("#suspense");
  await expect(suspense).toBeHidden();
  await finishReveal(page, "paused");
  await expect(page.locator("#awardArt strong")).toHaveText("ボーナス確定");
  await page.clock.resume();
  await page.reload();
  await expect(page.locator("#awardArt")).toBeVisible();
  for (const key of ["1", "2", "3"]) await page.keyboard.press(key);
  await expect
    .poll(async () => (await savedGame(page)).judge?.step)
    .toBe("win");
  await expect(suspense).toBeHidden();
  await expect(page.locator("#awardArt")).toBeVisible();
});

test("スキルの購入・台移動・使用で保存失敗を知らせ、次の保存成功で解除する", async ({
  page,
}) => {
  const s = initial();
  s.games = 900;
  s.coins = 3500;
  s.totalOut = 3000;
  s.prizes = afterShopIntro();
  s.skills = afterSkillIntro();
  s.skills.levels.moveSeat = 1;
  await seedSave(page, { s, sound: false }, 0.98);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(productionURL);
  await page.click("#skills");
  await page.evaluate((key) => {
    const original = Object.getOwnPropertyDescriptor(
      Storage.prototype,
      "setItem",
    )!;
    const write = Storage.prototype.setItem.bind(localStorage);
    Storage.prototype.setItem = function (name, value) {
      if (name === key)
        throw new DOMException("Storage full", "QuotaExceededError");
      write(name, value);
    };
    document.addEventListener("restoreWrite", () => {
      Object.defineProperty(Storage.prototype, "setItem", original);
    });
  }, primaryKey);
  const warning = page.locator("#skillWarning");
  await page.click('[data-id="flagBell"]');
  await page.click('[data-do="buy"]');
  await expect(warning).toBeInViewport();
  await expect(page.locator("#skillCoins")).toHaveText("1,700");
  await expect(page.locator('[data-do="buy"]')).toHaveCount(0);
  await page.click('[data-id="moveSeat"]');
  await page.click('[data-do="move"]');
  await expect(warning).toBeVisible();
  await page.click('[data-id="flagBell"]');
  await page.click('[data-do="use"]');
  await expect(page.locator("#warning")).toHaveAttribute("hidden", "", {
    timeout: 8000,
  });
  await expect(warning).toBeVisible();
  expect((await savedGame(page)).coins).toBe(3500);
  await page.evaluate(() => document.dispatchEvent(new Event("restoreWrite")));
  await page.click('[data-id="waitCut"]');
  await page.click('[data-do="buy"]');
  await expect(warning).toBeHidden();
  await page.reload();
  await expect(page.locator("#coins")).toHaveText("1700");
  expect((await savedGame(page)).skills).toMatchObject({
    levels: { flagBell: 1, moveSeat: 1, waitCut: 1 },
    spent: 1800,
    seatFrom: 900,
    flag: "flagBell",
  });
});

test("200Gでスキルを解放し、購入とフラグを本番セーブに記録する", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedSave(
    page,
    {
      s: {
        ...initial(),
        at: 1,
        games: 199,
        setting: 6,
        coins: 3500,
        prizes: afterShopIntro(),
        totalOut: 3000,
      },
      sound: false,
    },
    0.98,
  );
  await page.goto(productionURL);
  const skillKey = page.locator("#skills");
  await expect(skillKey).toBeHidden();
  for (const press of ["Space", "1", "2"]) await page.keyboard.press(press);
  await expect(skillKey).toBeHidden();
  await page.keyboard.press("3");
  await expect(skillKey).toHaveAttribute("data-ready", "");
  const intro = page.getByRole("dialog", { name: "スキル解放！" });
  await expect(intro).toContainText("速打ちの極意 Lv.1");
  await expect(intro).toContainText("4.1秒から3.5秒");
  await expect(intro).toContainText("累計200G");
  await intro.getByRole("button", { name: "スキルを見る" }).click();
  await expect(page.locator("#skillFloor button")).toHaveCount(46);
  const aim = page.locator('[data-id="autoAim"]');
  await expect(aim).toHaveAccessibleName(/？？？/);
  const waitCut = page.locator('[data-id="waitCut"]');
  const button = await waitCut.elementHandle();
  await waitCut.click();
  await expect(waitCut).toHaveAttribute("aria-expanded", "true");
  expect(await button?.evaluate((item) => item.isConnected)).toBe(true);
  await expect(page.locator("#skillDetail")).toContainText("速打ちの極意 Lv.1");
  await page.click('[data-do="buy"]');
  await expect(aim).toHaveAccessibleName(/おまかせ目押し/);
  await aim.click();
  await expect(page.locator("#skillDetail")).toContainText("条件まであと50G");
  await expect(page.locator('[data-id="aimMaster"]')).toHaveAccessibleName(
    /？？？/,
  );
  await page.click('[data-id="flagBell"]');
  await page.click('[data-do="buy"]');
  await page.click('[data-do="use"]');
  await expect(page.locator("#skillCoins")).toHaveText("1,697");
  await page.keyboard.press("Escape");
  await expect(page.locator("#skillSheet")).not.toBeVisible();
  await expect(page.locator("#skillTree")).toBeVisible();
  await page.click("#ok");
  await page.reload();
  await expect(page.locator("#coins")).toHaveText("1697");
  await expect(intro).toHaveCount(0);
  await page.keyboard.press("Space");
  await expect
    .poll(async () => (await savedGame(page)).spin?.common)
    .toBe(true);
  await page.reload();
  for (const key of "123") await page.keyboard.press(key);
  expect(await savedGame(page)).toMatchObject({
    games: 201,
    coins: 1709,
    forced: 0,
    skills: { spent: 1800, charging: { flagBell: 300 } },
  });
  await page.click("#skills");
  await expect(page.locator('[data-id="flagBell"]')).toContainText("あと300G");
});
test("スキル画面で消したバッジは再読み込み後も消えたままで、次の取得候補で再点灯する", async ({
  page,
}) => {
  await seedSave(
    page,
    {
      s: {
        ...initial(),
        setting: 6,
        at: 1,
        games: 249,
        coins: 1100,
        prizes: afterShopIntro(),
        totalOut: 600,
      },
      sound: false,
    },
    0.98,
  );
  await page.goto(productionURL);
  const key = page.locator("#skills");
  await expect(page.locator("#skillIntro")).toBeVisible();
  await page.click("#skillLater");
  await expect(key).toHaveAttribute("data-ready", "");
  await key.click();
  await expect(key).not.toHaveAttribute("data-ready", "");
  await page.click('[data-id="waitCut"]');
  await page.click('[data-do="buy"]');
  await page.click("#ok");
  // 公園の約束を購入できる状態で残しておく。
  await expect(key).not.toHaveAttribute("data-ready", "");
  await page.reload();
  await expect(key).toBeVisible();
  await expect(key).not.toHaveAttribute("data-ready", "");
  for (const press of ["Space", "1", "2", "3"])
    await page.keyboard.press(press);
  await expect(key).toHaveAttribute("data-ready", "");
  await key.click();
  await page.click("#ok");
  await expect(key).not.toHaveAttribute("data-ready", "");
  await page.reload();
  await expect(key).toBeVisible();
  await expect(key).not.toHaveAttribute("data-ready", "");
});

test("累計250Gでも速打ちLv.1を先に取得してから、おまかせ目押しを無料で取得する", async ({
  page,
}) => {
  await seedSave(
    page,
    { s: { ...initial(), at: 1, games: 250 }, sound: false },
    0.98,
  );
  await page.goto("/");
  await page.click("#skillOpen");
  await page.click('[data-id="autoAim"]');
  await page.click('[data-jump="waitCut"]');
  await page.click('[data-do="buy"]');
  await page.click('[data-id="autoAim"]');
  await page.click('[data-do="buy"]');
  await expect(page.locator('[data-id="aimMaster"]')).toHaveAccessibleName(
    /目押しの達人/,
  );
  await page.click("#ok");
  await page.reload();
  await page.click("#skills");
  expect((await savedGame(page)).skills).toMatchObject({
    levels: { waitCut: 1, autoAim: 1 },
    spent: 0,
  });
});
for (const width of [320, 1440]) {
  test("全開放とリセット、設定変更と高速オート " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
    await seedSave(page, { s: initial(), sound: false }, 0.98);
    await page.goto("/");
    await openDebug(page, "skills");
    await page.click("#unlockSkills");
    await page.click("#skills");
    await expect(page.locator("#skillTally")).toHaveText("46／46");
    await expect(page.locator("#skillFloor .mystery")).toHaveCount(0);
    await expect(page.locator('[data-id="zeroCeiling"]')).toHaveAccessibleName(
      /零ノ天井/,
    );
    await expect(page.locator('[data-id="zeroEclipse"]')).toHaveAccessibleName(
      /零ノ月蝕/,
    );
    const [wait, auto, aim, stage, seat, read] = await page
      .locator("#skillFloor")
      .evaluate((tree) =>
        [
          "waitCut",
          "autoPlay",
          "aimMaster",
          "stageMove",
          "moveSeat",
          "readSetting",
        ].map((id) => {
          const node = tree.querySelector(`[data-id="${id}"]`)!;
          const rect = node.getBoundingClientRect();
          return { center: rect.x + rect.width / 2, y: rect.y };
        }),
      );
    expect(auto.center).toBeCloseTo(wait.center, 0);
    expect(auto.y).toBeGreaterThan(wait.y);
    expect(stage.y).toBeGreaterThan(auto.y);
    expect(stage.center).toBeCloseTo(aim.center, 0);
    expect(stage.y).toBeCloseTo(seat.y, 0);
    expect(seat.center).toBeCloseTo(read.center, 0);
    expect(read.y).toBeGreaterThan(seat.y);
    await page.click('[data-id="goldKey"]');
    await page.click('[data-seat="7"]');
    await page.click('[data-do="setting"]');
    await expect(page.locator("#skillDetail")).toContainText("設定7");
    await page.click("#ok");
    expect((await savedGame(page)).setting).toBe(7);
    await page.reload();
    for (let n = 0; n < 5; n++) await page.click("#spinRate");
    await expect(page.locator("#spinRate")).toHaveText("×32");
    await page.click("#spinRun");
    await expect
      .poll(async () => (await savedGame(page)).games)
      .toBeGreaterThanOrEqual(10);
    await page.click("#skills");
    await page.click("#ok");
    await expect(page.locator("#spinRun")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    // Opening skills can pause animated auto between any two stops.
    const { spin } = await savedGame(page);
    if (spin) {
      // The auto stop can leave the reels behind a reveal. Wait for each
      // remaining reel to accept a stop before opening the debug panel.
      for (const i of [0, 1, 2]) {
        if (spin.stopped.includes(i)) continue;
        await page.locator(".stops button").nth(i).click();
      }
      expect((await savedGame(page)).spin).toBeNull();
    }
    await openDebug(page, "skills");
    await page.click("#resetSkills");
    await expect(page.locator("#spinControls")).toBeHidden();
    await expect(page.locator("#skills")).toBeHidden();
    expect((await savedGame(page)).skills?.levels).toEqual({});
  });
}

test("200Gを過ぎて未案内なら一度だけ案内し、あとで筐体から開ける", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await seedSave(
    page,
    { s: { ...initial(), games: 315, at: 1 }, sound: false },
    0.98,
  );
  await page.goto("/");
  const intro = page.getByRole("dialog", { name: "スキル解放！" });
  await intro.getByRole("button", { name: "あとで" }).click();
  await expect(intro).toBeHidden();
  await page.reload();
  await expect(page.locator("#skills")).toBeVisible();
  await page.click("#skills");
  await expect(page.locator("#skillTally")).toHaveText("0／46");
});

test("RUSH中も200Gの第3停止で案内し、遊技を保って閉じられる", async ({
  page,
}) => {
  const s = initial();
  s.games = 199;
  s.at = 1;
  s.mode = "rush";
  s.phase = "main";
  s.left = 15;
  await seedSave(page, { s, sound: false }, 0.98);
  await page.goto("/");
  await expect(page.locator("#games")).toHaveText("199");
  for (const press of ["Space", "1", "2", "3"])
    await page.keyboard.press(press);
  const notice = page.getByRole("dialog", { name: "スキル解放！" });
  await expect(notice).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(notice).toBeHidden();
  await expect(page.locator("#skills")).toBeVisible();
  expect(await savedGame(page)).toMatchObject({
    games: 200,
    mode: "rush",
    left: 14,
  });
  await page.reload();
  await page.keyboard.press("Space");
  expect((await savedGame(page)).spin).not.toBeNull();
});

test("等速オートでもレバーから3停止まで繰り返し、フラグを勝手に使わない", async ({
  page,
}) => {
  await seedSave(page, { s: initial(), sound: false }, 0.98);
  await page.goto("/");
  await openDebug(page, "skills");
  await page.click("#unlockSkills");
  await page.click("#spinRun");
  await expect
    .poll(async () => (await savedGame(page)).games, { timeout: 9000 })
    .toBeGreaterThanOrEqual(2);
  await page.click("#spinRun");
  const s = await savedGame(page);
  expect(s.skills?.flag).toBeUndefined();
  expect(s.skills?.charging).toEqual({});
  await expect(page.locator("#spinRun")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
});

test("日常の移動先を予約・変更し、再読み込み後に取り消せる", async ({
  page,
}) => {
  const s = initial({ place: "night", remaining: 10, pending: false });
  s.games = 6000;
  s.skills = afterSkillIntro();
  s.skills.levels.moveSeat = 5;
  await seedSave(page, { s, sound: false }, 0.98);
  await page.goto(productionURL);
  await page.click("#skills");
  await page.click('[data-id="stageMove"]');
  await page.click('[data-do="buy"]');
  const places = page.getByRole("combobox", { name: "次の日常ステージ" });
  await expect(places.locator("option:not(:disabled)")).toHaveCount(9);
  await expect(places).not.toContainText(/放課後|夜の公園|秘密の特訓場/);
  await places.selectOption("arcade");
  await expect(page.locator("#skillDetail")).toContainText(
    "予約中：ゲームセンター",
  );
  await places.selectOption("river");
  await page.reload();
  await page.click("#skills");
  await page.click('[data-id="stageMove"]');
  await expect(places).toHaveValue("river");
  await page.getByRole("button", { name: "予約を取り消す" }).click();
  await expect(places).toHaveValue("");
  expect((await savedGame(page)).skills?.destination).toBeUndefined();
});
