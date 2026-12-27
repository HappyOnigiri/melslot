import assert from "node:assert/strict";
import test from "node:test";
import { score } from "../src/share/score.ts";
import { beforeSettlement, holdScene } from "../src/scene-view.ts";
import {
  admit,
  checkFloor,
  leave,
  minimum,
  prepareFloor,
  sit,
  stats,
  unlock,
} from "../src/casino/floors.ts";
import {
  finished,
  floors,
  localDay,
  played,
  rateOf,
  settings,
  type Floor,
} from "../src/casino/rules.ts";
import {
  borrow,
  broke,
  initial,
  maxBet,
  start,
  stop,
} from "../src/engine/game.ts";
import { medalDifference } from "../src/engine/medals.ts";
import { exchange, unlockShop } from "../src/prizes/collection.ts";
import { prizes } from "../src/prizes/catalog.ts";
import { progress, skillWait, unlocked } from "../src/skills/progress.ts";
import { restoreGameState } from "../src/save-state.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { snapshot, playGame } from "./support.ts";

function row(): Floor {
  return {
    day: localDay(),
    seats: settings.map((setting) => ({
      setting,
      history: {
        games: 2001,
        cz: 6,
        hits: 14,
        at: 3,
        high: 12,
        low: 0,
        graph: [...Array<number>(81).fill(0), 12],
      },
    })),
  };
}
function shop(coins = 3000000) {
  const s = initial();
  assert.equal(unlock(s), undefined);
  s.coins =
    coins + 300000 + prizes.slice(0, 30).reduce((sum, p) => sum + p.cost, 0);
  s.totalOut = s.coins - 500;
  assert(unlockShop(s));
  delete s.prizes!.tutorial;
  for (const p of prizes.slice(0, 30)) assert(exchange(s, p.id));
  assert(exchange(s, "ticket"));
  const c = unlock(s)!;
  c.floors = floors.map(row);
  return s;
}

await test("入場条件は各階の500回分、台移動は無料、退出で再判定", () => {
  assert.deepEqual(
    floors.map((_, k) => minimum(k)),
    [150000, 750000, 3000000],
  );
  for (const k of floors.keys()) {
    const s = shop(minimum(k) - 1);
    assert(!admit(s, k));
    s.coins++;
    assert(admit(s, k));
    assert(!admit(s, k));
    const a = sit(s, 1)!;
    assert.equal(a.coins, minimum(k));
    assert.equal(rateOf(a), floors[k].rate);
    playGame(a, "miss", 0.98);
    const b = sit(leave(a)!, 0)!;
    assert.equal(b.coins, minimum(k) - floors[k].rate * 3);
    const normal = leave(b)!;
    delete normal.casino!.inside;
    assert(!admit(normal, k));
  }
});

await test("通常の予約・進行を保ち、裏ではウェイトなし。リプレイと払出に倍率を一度だけ適用", () => {
  const s = shop();
  s.games = 200;
  const skills = progress(s);
  skills.introduced = true;
  const before = structuredClone(skills);
  const normalNet = medalDifference(s);
  assert(admit(s, 2));
  let a = sit(s, 5)!;
  assert.equal(skillWait(a), 0);
  assert(!unlocked(a));
  assert.equal(a.skills, undefined);
  assert(maxBet(a));
  assert.equal(a.coins, 2994000);
  assert(start(a, "replay", () => 0.98));
  assert(!leave(a));
  for (const i of [0, 1, 2]) assert(stop(a, i));
  assert(a.replay);
  assert.equal(a.coins, 2994000);
  playGame(a, "common", 0.98);
  assert.equal(a.pay, 15);
  assert.equal(a.coins, 3024000);
  assert.equal(medalDifference(a), 24000);
  assert.equal(a.totalIn, 3);
  assert.equal(a.totalOut, 15);
  a = readTransfer(writeTransfer(snapshot(a))).s;
  const back = leave(a)!;
  assert.equal(back.coins, 3024000);
  assert.equal(back.games, 200);
  assert.equal(medalDifference(back), normalNet);
  assert.deepEqual(back.skills, before);
  const seat = back.casino!.floors[2]!.seats[5];
  assert.equal(stats(seat).games, 2003);
  assert.equal(stats(seat).graph.at(-1), 24);
  assert.equal(stats(seat).high, 24);
  const again = sit(back, 5)!;
  assert.equal(again.games, 2);
  assert.equal(again.coins, 3024000);
});

await test("X投稿は実遊技だけを全台で集計し、台移動・入れ替え・復元で二重計上しない", () => {
  const s = shop();
  s.games = 999;
  const before = score(s);
  assert(before.moon);
  assert(admit(s, 1));
  const seat = sit(s, 3)!;
  playGame(seat, "miss", 0.98);
  const during = score(seat);
  assert.equal(during.net, before.net - 1500);
  assert.equal(during.games, 1000);
  const live = score(seat, { paid: 105 });
  assert.equal(live.text.split("\n")[1], "ライブRUSHで52,500枚獲得！");
  assert.deepEqual(live, { ...during, live: 52500, text: live.text });
  const back = leave(seat)!;
  assert.deepEqual(score(back), during);
  const c = back.casino!;
  c.floors[1]!.day = 20200101;
  assert(checkFloor(c, 1));
  assert.deepEqual(score(restoreGameState(back)), during);
  delete c.retiredGames;
  assert.equal(score(restoreGameState(back)).games, 999);
});

await test("回転前の投入は離席時に返し、残高不足でも裏では追加貸出をしない", () => {
  const s = shop();
  admit(s, 1);
  const a = sit(s, 1)!;
  a.coins = 1500;
  assert(maxBet(a));
  assert.equal(a.coins, 0);
  const normal = leave(a)!;
  assert.equal(normal.coins, 1500);
  const resumed = sit(normal, 1)!;
  assert(!resumed.bet);
  playGame(resumed, "miss", 0.98);
  assert(broke(resumed));
  borrow(resumed);
  assert.equal(resumed.coins, 0);
  assert(!start(resumed));
  const outside = leave(resumed)!;
  delete outside.casino!.inside;
  borrow(outside);
  assert.equal(outside.coins, 500);
});

await test("0時は遊技中の階だけを保留し、離席で一度だけ差枚を確定する", () => {
  const s = shop();
  const c = s.casino!;
  admit(s, 1);
  const a = sit(s, 3)!;
  for (const f of c.floors) f!.day = 20200101;
  assert(checkFloor(c, 0));
  assert(!checkFloor(c, 1));
  assert(!finished(a));
  playGame(a, "miss", 0.98);
  assert.equal(leave(a)!.coins, 2998500);
  assert.equal(c.retired, -1500);
  assert.equal(c.floors[1]!.reason, "midnight");
  assert.equal(c.floors[1]!.seats.length, 0);
  assert(!checkFloor(c, 1));
  assert.equal(c.retired, -1500);
});

await test("10,000Gは6台の実遊技だけを合算し、中断したRUSHとボーナスを消化してから入れ替える", () => {
  const s = shop();
  const c = s.casino!;
  const f = c.floors[0]!;
  admit(s, 0);
  let a = sit(s, 0)!;
  a.games = 4999;
  a.mode = "rush";
  const b = sit(leave(a)!, 1)!;
  b.games = 4000;
  b.mode = "bonus";
  const last = sit(leave(b)!, 2)!;
  last.games = 1000;
  assert(!finished(last));
  playGame(last, "miss", 0.98);
  assert(finished(last));
  assert(!start(last));
  let n = leave(last)!;
  assert.equal(played(f), 10000);
  assert.equal(f.reason, "limit");
  assert(!sit(n, 2));
  a = sit(n, 0)!;
  assert.equal(a.mode, "rush");
  assert(!finished(a));
  a.mode = "normal";
  assert(finished(a));
  n = leave(a)!;
  assert(!sit(n, 0));
  const next = sit(n, 1)!;
  assert.equal(next.mode, "bonus");
  next.mode = "normal";
  leave(next);
  assert.equal(f.seats.length, 0);
  assert.equal(c.retired, -300);
});

await test("参考履歴は各設定1台、2,000〜8,000G。途中で離れたときは生成を中断", async () => {
  assert.equal(await prepareFloor(() => false), undefined);
  const f = await prepareFloor(() => true);
  assert(f);
  assert.deepEqual(
    f.seats.map((seat) => seat.setting).sort((a, b) => a - b),
    settings,
  );
  for (const { history: h, game } of f.seats) {
    assert(h.games >= 2000 && h.games <= 8000);
    assert.equal(game, undefined);
    assert(h.graph.every((x) => x <= h.high && x >= h.low));
  }
  const s = shop();
  s.casino!.floors[0] = f;
  assert(admit(s, 0));
  const a = sit(s, 0)!;
  for (let i = 0; i < 26; i++) playGame(a, "miss", 0.98);
  const n = restoreGameState(leave(a));
  const seat = n.casino!.floors[0]!.seats[0];
  const h = stats(seat);
  assert.equal(h.games, seat.history.games + 26);
  assert.equal(h.graph.at(-1), h.graph.at(-3)! - 78);
  assert.equal(played(n.casino!.floors[0]!), 26);
});

await test("旧オートボタンで裏の台に残った空のスキル情報だけを取り除いて復元する", () => {
  const s = shop();
  s.games = 600;
  progress(s).levels = { waitCut: 5, autoPlay: 1 };
  progress(s).autoCompact = true;
  assert(admit(s, 0));
  const first = sit(s, 0)!;
  progress(first).autoCompact = true;
  playGame(first, "miss", 0.98);
  const second = sit(leave(first)!, 1)!;
  progress(second);
  const restored = restoreGameState(second);
  assert.equal(restored.skills, undefined);
  assert.equal(restored.coins, second.coins);
  const normal = leave(restored)!;
  assert.deepEqual(normal.skills, s.skills);
  const resumed = sit(normal, 0)!;
  assert.equal(resumed.skills, undefined);
  assert.equal(resumed.games, 1);
});

await test("復元時に設定の重複、不正な台番号、進行と異なるグラフ、チケットの欠落を拒否", () => {
  const s = shop();
  admit(s, 1);
  const a = sit(s, 3)!;
  for (const change of [
    (b: typeof a) => {
      b.casino!.floors[1]!.seats[0].setting = 2;
    },
    (b: typeof a) => {
      b.casino!.seat = 6;
    },
    (b: typeof a) => {
      b.casino!.floors[0]!.seats[3].history.graph.pop();
    },
    (b: typeof a) => {
      delete b.prizes;
    },
    (b: typeof a) => {
      b.setting = 3;
    },
    (b: typeof a) => {
      progress(b).levels.waitCut = 1;
    },
    (b: typeof a) => {
      progress(b).spent = 1;
    },
  ]) {
    const bad = structuredClone(a);
    change(bad);
    assert.throws(() => restoreGameState(bad));
  }
});

await test("未告知のCZ・RUSH・ボーナスは、離席しても台選びに先出ししない", () => {
  for (const flag of ["cz", "at", "legend"] as const) {
    const s = shop();
    admit(s, 0);
    const a = sit(s, 0)!;
    assert(start(a, flag, () => 0.94));
    assert(stop(a, 0));
    assert(stop(a, 1));
    const before = beforeSettlement(a);
    assert(stop(a, 2));
    holdScene(a, before);
    const n = restoreGameState(leave(a));
    const seat = n.casino!.floors[0]!.seats[0];
    const d = stats(seat);
    assert.equal(d.games, seat.history.games + 1);
    for (const id of ["cz", "hits", "at"] as const)
      assert.equal(d[id], seat.history[id]);
  }
});
await test("突破が保証されたCZは10,000Gでも日付変更でもボーナスまで続く", () => {
  for (const reason of ["limit", "midnight"]) {
    const s = shop();
    admit(s, 0);
    const a = sit(s, 0)!;
    if (reason === "limit") a.games = 9997;
    const f = a.casino!.floors[0]!;
    if (reason === "midnight") f.day = 20200101;
    playGame(a, "cz", 0.98);
    playGame(a, "miss", 0.98);
    playGame(a, "strong", 0.98);
    assert(a.run?.locked);
    assert(!finished(a));
    const n = leave(a)!;
    assert.equal(f.reason, reason);
    assert(!sit(n, 1));
    const resumed = sit(n, 0)!;
    for (let i = 0; i < 3; i++) playGame(resumed, "miss", 0.98);
    assert(resumed.judge || resumed.mode === "bonus");
  }
});
await test("終演後に投入と離席を繰り返しても終演絵は1件", () => {
  const s = shop();
  admit(s, 0);
  let a = sit(s, 0)!;
  playGame(a, "at", 0.99);
  for (let i = 0; i < 8; i++) playGame(a, "bell", 0.99);
  playGame(a, "replay", 0.99);
  for (let i = 0; i < 19; i++) playGame(a, "miss", 0.99);
  for (let i = 0; i < 3; i++) {
    assert(maxBet(a));
    assert.equal(a.pictures?.counts.end, 1);
    a = sit(restoreGameState(leave(a)), 0)!;
  }
});
