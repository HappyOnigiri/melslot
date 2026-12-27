import { photos } from "../src/album/catalog.ts";
import { canClaimPass } from "../src/prizes/pass.ts";
import { setSkills } from "../src/debug/skills.ts";
import { bonusPicture, curtainPicture } from "../src/premiere.ts";
import { rates } from "../src/prizes/strategy.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { initial } from "../src/engine/game.ts";
import { medalDifference } from "../src/engine/medals.ts";
import { resetSeat } from "../src/engine/seat.ts";
import { prizes } from "../src/prizes/catalog.ts";
import {
  decorate,
  exchange,
  stock,
  suggestedSlot,
  unlockShop,
} from "../src/prizes/collection.ts";
import { restoreGameState } from "../src/save-state.ts";
import { progress } from "../src/skills/progress.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot } from "./support.ts";

function openShop(coins = 500000) {
  const s = initial();
  s.coins = coins;
  s.totalOut = coins - 500;
  assert(unlockShop(s));
  delete s.prizes!.tutorial;
  return s;
}
const transfer = (s: ReturnType<typeof initial>) =>
  readTransfer(writeTransfer(snapshot(s))).s;
const lineup = (s: ReturnType<typeof initial>) => stock(s).map((p) => p.id);

await test("所持1,000枚以上で一度だけ解放し、案内の途中でも引き継げる", () => {
  const s = transfer(initial());
  assert.equal("prizes" in s, false);
  s.coins = 999;
  s.totalOut = 499;
  assert(!unlockShop(s));
  assert.deepEqual(stock(s), []);
  assert(!exchange(s, "nagi"));
  s.coins++;
  s.totalOut++;
  assert(unlockShop(s));
  assert.equal(transfer(s).prizes?.tutorial, "welcome");
  assert(!exchange(s, "nagi"));
  s.prizes!.tutorial = "decorate";
  assert.equal(transfer(s).prizes?.tutorial, "welcome");
  delete s.prizes!.tutorial;
  assert(exchange(s, "nagi"));
  assert(!unlockShop(s));
  assert.equal(s.coins, 400);
  const restored = transfer(s);
  assert.deepEqual(restored.prizes, s.prizes);
  assert(!unlockShop(restored));
  restored.coins += 2000;
  assert(!unlockShop(restored));
  assert.equal(restored.prizes?.tutorial, undefined);
});

await test("36点は価格が異なる昇順で同ジャンルの3連続なし。最初の3点と最大額、総額を固定", () => {
  const s = openShop(15313650);
  assert.equal(prizes.length, 36);
  assert.equal(new Set(prizes.map((p) => p.id)).size, prizes.length);
  assert.deepEqual(lineup(s), ["nagi", "walk", "melPlush"]);
  assert.deepEqual(
    stock(s).map((p) => [p.kind, p.cost]),
    [
      ["badge", 600],
      ["panel", 800],
      ["plush", 1000],
    ],
  );
  assert.deepEqual(
    prizes
      .filter((p) => ["nagiPlush", "guide", "encore"].includes(p.id))
      .map((p) => p.cost),
    [1800, 43000, 83000],
  );
  assert.equal(prizes[5].id, "nagiPlush");
  for (const [i, item] of prizes.entries()) {
    if (i) assert(item.cost > prizes[i - 1].cost);
    if (i >= 2)
      assert(new Set(prizes.slice(i - 2, i + 1).map((p) => p.kind)).size > 1);
    assert.deepEqual(stock(s), prizes.slice(i, i + 3));
    assert(exchange(s, item.id, suggestedSlot(s.prizes!.equipped, item)));
  }
  assert.equal(s.coins, 14500);
  assert.equal(s.prizes?.spent, 15299150);
  assert.equal(prizes.at(-1)?.cost, 10000000);
  assert.equal(s.prizes?.equipped.front, "rainbowDuo");
  assert.equal(s.prizes?.paid.nagiStatue, 1000000);
  assert.equal(s.prizes?.equipped.plush, "melStatue");
  assert.equal(s.prizes?.equipped.plushRight, "nagiStatue");
  assert.deepEqual(stock(s), []);
  assert.equal(s.prizes?.equipped.panel, "encore");
  assert(!decorate(s, "guide", "panel"));
  assert.deepEqual(transfer(s).prizes, s.prizes);
});

await test("借りた分も交換でき、差枚と遊技の投入・払出はスキルと合算しても変わらない", () => {
  const s = openShop(1000);
  s.coins = 800;
  s.loan = 500;
  progress(s).spent = 1800;
  s.totalOut = 1600;
  const before = medalDifference(s);
  assert(!exchange(s, "melPlush"));
  assert(!exchange(s, "mel"));
  assert(!exchange(s, "walk", "badge"));
  assert(!decorate(s, "nagi", "badge"));
  assert.equal(s.coins, 800);
  assert(exchange(s, "walk", "panel"));
  assert.equal(s.coins, 0);
  assert.equal(s.loan, 500);
  assert.equal(s.totalOut, 1600);
  assert.equal(s.totalIn, 0);
  assert.equal(medalDifference(s), before);
  assert.equal(medalDifference(resetSeat(s)), before);
  assert.deepEqual(lineup(s), ["nagi", "melPlush", "mel"]);
});

await test("順不同で交換しても二重購入なし。左右の移動・交換・取り外しと台移動は無料", () => {
  const s = openShop();
  assert(exchange(s, "melPlush", "plushRight"));
  assert.deepEqual(lineup(s), ["nagi", "walk", "mel"]);
  assert(!exchange(s, "melPlush"));
  assert(exchange(s, "mel", "badgeRight"));
  assert(exchange(s, "nagi", "badge"));
  for (const p of prizes.slice(0, 5))
    if (!s.prizes!.owned.includes(p.id)) assert(exchange(s, p.id));
  const nagi = prizes.find((p) => p.id === "nagiPlush")!;
  assert.equal(suggestedSlot(s.prizes!.equipped, nagi), "plush");
  assert(exchange(s, nagi.id, "plush"));
  const cash = s.coins;
  assert(decorate(s, "melPlush", "plush"));
  assert(decorate(s, "mel", "badge"));
  assert.deepEqual(s.prizes?.equipped, {
    plush: "melPlush",
    plushRight: "nagiPlush",
    badge: "mel",
    badgeRight: "nagi",
  });
  assert(!decorate(s, "nagiPlush", "panel"));
  assert(decorate(s, "nagi", "badgeRight"));
  assert(decorate(s, "mel", "badgeRight"));
  assert(decorate(s, "walk", "panel"));
  assert(decorate(s, "river", "panel"));
  assert.equal(s.coins, cash);
  const next = resetSeat(transfer(s));
  assert.deepEqual(next.prizes, s.prizes);
  assert(decorate(next, "river", "panel"));
  assert.deepEqual(next.prizes?.equipped, {
    plush: "melPlush",
    plushRight: "nagiPlush",
    badgeRight: "mel",
  });
  assert.equal(s.prizes?.equipped.panel, "river");
});

await test("景品の価格や並び順が変わっても、IDと交換時の支払額で復元する", () => {
  const s = openShop();
  assert(exchange(s, "nagi", "badge"));
  s.prizes!.paid.nagi = 1000;
  s.prizes!.spent = 1000;
  s.coins -= 400;
  const item = prizes[0];
  const price = item.cost;
  try {
    Reflect.set(item, "cost", 5500);
    Reflect.set(prizes, 0, prizes[4]);
    Reflect.set(prizes, 4, item);
    const restored = transfer(s);
    assert.deepEqual(restored.prizes, s.prizes);
    assert.equal(restored.prizes?.spent, 1000);
    assert.equal(restored.coins, s.coins);
    assert(exchange(restored, "walk"));
    assert.equal(transfer(restored).prizes?.spent, 1800);
  } finally {
    Reflect.set(prizes, 4, prizes[0]);
    Reflect.set(prizes, 0, item);
    Reflect.set(item, "cost", price);
  }
});

await test("不正な所持・重複・不正な装着位置・支払額と案内の矛盾は読み込まない", () => {
  const s = openShop();
  assert(exchange(s, "nagi", "badge"));
  for (const change of [
    { owned: ["missing"] },
    { owned: ["nagi", "nagi"], spent: 2000 },
    { owned: ["encore"], paid: { nagi: 80000 }, spent: 80000, equipped: {} },
    { equipped: { badge: "mel" } },
    { equipped: { badge: "nagi", badgeRight: "nagi" } },
    { equipped: { panel: "nagi" } },
    { equipped: { shelf: "nagi" } },
    { paid: {} },
    { paid: { nagi: 1000, walk: 2000 } },
    { paid: { nagi: -1 }, spent: -1 },
    { paid: { nagi: 1.5 }, spent: 1.5 },
    { spent: 0 },
    { tutorial: "welcome" },
    { tutorial: "unknown", owned: [], spent: 0, equipped: {} },
  ]) {
    const bad = structuredClone(s);
    Object.assign(bad.prizes!, change);
    assert.throws(() => restoreGameState(bad));
  }
});

await test("非公式攻略情報の設定1〜6の出現率は通常絵を含めて抽選と一致する", () => {
  for (const setting of [1, 2, 3, 4, 5, 6] as const) {
    const counts = new Map<string, number>();
    for (let i = 0; i < 1000; i++) {
      const rng = () => (i + 0.5) / 1000;
      for (const id of [
        bonusPicture(setting, rng) ?? "bonus",
        curtainPicture(setting, rng) ?? "end",
      ])
        counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    for (const [id, row] of Object.entries(rates)) {
      assert.equal(row.length, 6);
      assert.equal(row[setting - 1], (counts.get(id) ?? 0) / 10, id);
    }
  }
});

await test("先頭31点の所持者は1枚不足なら交換できず、借入込み10万枚で冊子を交換できる", () => {
  const s = openShop(999149);
  for (const item of prizes.slice(0, 31)) assert(exchange(s, item.id));
  const restored = transfer(s);
  assert.deepEqual(lineup(restored), ["strategy", "ticket", "nagiStatue"]);
  assert.equal(restored.coins, 99999);
  assert(!exchange(restored, "strategy"));
  restored.coins++;
  restored.loan++;
  assert(exchange(restored, "strategy"));
  assert.equal(restored.coins, 0);
  assert.equal(restored.prizes?.paid.strategy, 100000);
  assert(!exchange(restored, "strategy"));
});

await test("従来の全景品を所持していても写真は順不同で交換でき、筐体には装着できない", () => {
  const s = openShop(15299150);
  for (const item of prizes)
    if (item.kind !== "photo") assert(exchange(s, item.id));
  const restored = transfer(s);
  assert.deepEqual(lineup(restored), ["nagiPhoto", "melPhoto"]);
  assert(!exchange(restored, "melPhoto", "panel"));
  assert(exchange(restored, "melPhoto"));
  assert.equal(restored.coins, 3000);
  assert(!decorate(restored, "melPhoto", "panel"));
  assert(exchange(restored, "nagiPhoto"));
  assert.equal(restored.coins, 0);
  assert.deepEqual(transfer(restored).prizes, restored.prizes);
});

await test("パスは全実績・全スキル最大・通常景品全交換が必要。残高は問わない", () => {
  const s = openShop(prizes.reduce((sum, p) => sum + p.cost, 0));
  setSkills(s, true);
  s.album = { unlocked: [...photos.keys()], unread: [] };
  for (const p of prizes) {
    assert(!canClaimPass(s));
    assert(exchange(s, p.id));
  }
  assert.equal(s.coins, 0);
  assert(canClaimPass(s));
  const last = s.album.unlocked.pop()!;
  assert(!canClaimPass(s));
  s.album.unlocked.push(last);
  delete s.skills!.levels.waitCut;
  assert(!canClaimPass(s));
});
