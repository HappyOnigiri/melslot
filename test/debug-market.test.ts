import assert from "node:assert/strict";
import test from "node:test";
import { leave, minimum, sit, stats } from "../src/casino/floors.ts";
import {
  finished,
  limit,
  localDay,
  played,
  settings,
} from "../src/casino/rules.ts";
import {
  balance,
  enterCasino,
  floorInfo,
  setPrizes,
  stageTurnover,
} from "../src/debug/market.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { medalDifference } from "../src/engine/medals.ts";
import { prizes } from "../src/prizes/catalog.ts";
import { decorate, exchange, stock } from "../src/prizes/collection.ts";
import { restoreGameState } from "../src/save-state.ts";

function visit(k = 0) {
  const s = initial();
  assert(enterCasino(s, k));
  s.casino!.floors[k] = {
    day: localDay(),
    seats: settings.map((setting) => ({
      setting,
      history: {
        games: 2000,
        hits: 5,
        cz: 4,
        at: 3,
        low: 0,
        high: 0,
        graph: Array(81).fill(0),
      },
    })),
  };
  return s;
}

await test("残高は整数で指定し、変更や景品の取得で差枚を動かさない", () => {
  for (const value of ["", "2.5", "5e3", "-1", "1,00", "NaN", "1000000000000"])
    assert.equal(balance(value), undefined);
  assert.equal(balance("0"), 0);
  assert.equal(balance(" 3,300,000 "), 3300000);
  assert.equal(balance("999999999999"), 999999999999);
  const s = initial();
  s.coins = 300000;
  assert(setPrizes(s, "all"));
  assert.equal(medalDifference(s), 0);
  assert.equal(s.coins, 300000);
  assert.equal(s.prizes?.owned.length, prizes.length);
  assert(decorate(s, "walk", "panel"));
  assert(setPrizes(s, "all"));
  assert.deepEqual(restoreGameState(s).prizes, s.prizes);
  assert.equal(s.prizes?.equipped.panel, "walk");
  assert(enterCasino(s));
  assert(setPrizes(s, "reset"));
  assert.equal(s.casino, undefined);
  assert.deepEqual(restoreGameState(s).prizes, {
    owned: [],
    paid: {},
    spent: 0,
    equipped: {},
  });
  assert.equal(s.coins, 300000);
});

await test("入荷の1点前ではどの商品を選んでも次にチケットが並び、購入後に全階へ入れる", () => {
  const s = initial();
  assert(setPrizes(s, "before"));
  assert.equal(s.prizes?.owned.length, 29);
  assert(!stock(s).some((p) => p.id === "ticket"));
  for (const item of stock(s)) {
    const a = structuredClone(s);
    assert(exchange(a, item.id));
    assert.equal(stock(a).at(-1)?.id, "ticket");
    assert(exchange(a, "ticket"));
    assert(restoreGameState(a).coins >= minimum(2));
  }
  s.coins = 10000000;
  assert(setPrizes(s, "ready"));
  assert.equal(s.prizes?.owned.length, 30);
  assert.equal(s.coins, 10000000);
  assert(exchange(s, "ticket"));
  assert.equal(restoreGameState(s).coins, 9700000);
});

await test("直接入場は必要な分だけ補充し、着席中と回転中の景品変更や二重入場を拒否", () => {
  const s = initial();
  assert(!enterCasino(s, 5));
  assert(!restoreGameState(s).prizes);
  assert(enterCasino(s));
  assert.equal(s.coins, 500);
  assert.deepEqual(s.prizes?.owned, ["ticket"]);
  assert(start(s, "miss", () => 0.98));
  assert(!setPrizes(s, "all"));
  assert(!enterCasino(s, 1));
  for (const k of [0, 1, 2]) {
    const lobby = visit(k);
    assert.equal(lobby.coins, minimum(k));
    const seat = sit(lobby, 1)!;
    assert(!setPrizes(seat, "reset"));
    assert(!enterCasino(seat, 0));
    assert(start(seat, "miss", () => 0.98));
    assert(!stageTurnover(seat, k, true));
    assert(!stageTurnover(seat, k, false));
    assert.equal(restoreGameState(seat).casino?.inside, k);
  }
});

await test("残り1Gは全台合算で、差枚グラフ・ライブ・総回転数に架空の履歴を作らない", () => {
  const first = sit(visit(), 2)!;
  assert(start(first, "miss", () => 0.98));
  for (const i of [0, 1, 2]) stop(first, i);
  const next = sit(leave(first)!, 1)!;
  const before = stats(next.casino!.floors[0]!.seats[2]);
  assert(stageTurnover(next, 0, false));
  assert(!stageTurnover(next, 0, false));
  const active = restoreGameState(structuredClone(next));
  assert.equal(active.games, 0);
  assert.equal(floorInfo(active, 0).games, limit - 1);
  const f = active.casino!.floors[0]!;
  assert.deepEqual(stats(f.seats[2]), before);
  assert(start(active, "miss", () => 0.98));
  for (const i of [0, 1, 2]) stop(active, i);
  assert(finished(active));
  const normal = leave(active)!;
  assert.equal(normal.casino?.floors[0]?.reason, "limit");
  assert.equal(restoreGameState(normal).games, 0);
  f.debugGames = limit;
  assert.throws(() => restoreGameState(normal));
});

await test("0時の再現は対象階だけ。着席中は離席まで保留し、未消化の当たりも残す", () => {
  const s = sit(visit(), 1)!;
  const c = s.casino!;
  c.floors[2] = visit(2).casino!.floors[2];
  const other = structuredClone(c.floors[2]);
  assert(stageTurnover(s, 0, true));
  assert.equal(c.floors[0]!.reason, undefined);
  assert(!finished(s));
  assert(!stageTurnover(s, 2, true));
  assert.equal(played(c.floors[0]!), 0);
  const loaded = restoreGameState(structuredClone(s));
  loaded.mode = "cz";
  loaded.run = { part: 1, clear: false, locked: true, drive: false };
  const normal = leave(loaded)!;
  const f = normal.casino!.floors[0]!;
  assert.equal(f.reason, "midnight");
  assert.equal(f.seats.length, 6);
  assert(!sit(normal, 0));
  assert(sit(normal, 1));
  assert.deepEqual(c.floors[2], other);
});
