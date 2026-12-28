import assert from "node:assert/strict";
import { test } from "node:test";
import { startDebug, stopDebug } from "../src/debug/draw.ts";
import { debugPreferences } from "../src/debug/preferences.ts";
import { totalMeter } from "../src/engine/counters.ts";
import { borrow, initial, maxBet, start, stop } from "../src/engine/game.ts";
import { liveNet, remainingForFinale } from "../src/engine/results.ts";
import { roles } from "../src/engine/rules.ts";
import type { GameState } from "../src/engine/types.ts";
import { showStats } from "../src/panels.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import {
  enterBonus,
  finishDriveJudge,
  flyDrive,
  malformed,
  playGame,
  snapshot,
} from "./support.ts";

function restore(s: GameState) {
  return readTransfer(writeTransfer(snapshot(s))).s;
}
function finish(s: GameState, order = s.spin!.nav ?? [0, 1, 2]) {
  for (const i of order) if (!s.spin!.stopped.includes(i)) assert(stop(s, i));
}
function lastST(net: number) {
  const s = initial();
  playGame(s, "at", 0.98);
  Object.assign(s, {
    mode: "rush",
    phase: "st",
    left: 1,
    bonusType: "",
    verdict: null,
    intervalNet: net,
  });
  return s;
}

await test("MAX BET、借入、リプレイ、CZ、初当たりと次のATをまたいで第3停止の実差枚だけを数える", () => {
  let s = initial();
  assert(maxBet(s));
  assert.equal(s.intervalNet, 0);
  assert(start(s, "replay", () => 0.9));
  stop(s, 0);
  stop(s, 1);
  s = restore(s);
  assert.equal(s.intervalNet, 0);
  stop(s, 2);
  assert.equal(s.intervalNet, -3);
  playGame(s, "common", 0.98);
  assert.equal(s.intervalNet, 12);
  for (const flag of ["cz", "miss", "common", "judge"] as const) {
    playGame(s, flag, 0.98);
    assert.equal(s.intervalNet, s.totalOut - s.totalIn);
  }
  s = lastST(-996);
  playGame(s, "miss", 0.98);
  assert.equal(s.mode, "normal");
  assert.equal(s.intervalNet, -999);
  playGame(s, "at", 0.98);
  assert.equal(s.intervalNet, -1002);
  assert.equal(s.at, 2);
  s = initial();
  for (let i = 0; i < 166; i++) playGame(s, "miss", 0.98);
  borrow(s);
  assert.equal(s.intervalNet, -498);
  assert.equal(s.loan, 500);
});

await test("ナビ無視の1枚を補填しない。遊技データは区間と今回のライブを別々に表示する", (t) => {
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      getElementById: () => ({ setAttribute() {}, append() {} }),
      createElement: () => ({ append() {} }),
    },
  });
  t.after(() => Reflect.deleteProperty(globalThis, "document"));
  const s = initial();
  enterBonus(s, "double");
  assert(start(s, "bell", () => 0.52));
  assert(s.spin?.nav);
  finish(s, [0, 1, 2]);
  assert.equal(s.pay, 1);
  assert.equal(s.intervalNet, -8);
  assert.equal(liveNet(s), -5);
  assert.equal(remainingForFinale(s), 2394);
  for (const state of [s, restore(s)]) {
    let html = "";
    showStats(
      state,
      (_, body) => {
        html = body;
      },
      () => {},
    );
    assert(html.includes("有利区間差枚</dt><dd>-8 枚"));
    assert(html.includes("強制完走まで</dt><dd>2,394 枚"));
    assert(html.includes("今回のライブ差枚</dt><dd>-5 枚"));
  }
});

await test("2,385枚からリプレイと共通ベルを引いても2,400枚以内。ボーナスの途中で即切断し残りや特典を消す", () => {
  const s = initial();
  enterBonus(s, "double");
  s.intervalNet = 2373;
  playGame(s, "bell", 0.98);
  assert.equal(s.intervalNet, 2385);
  assert.equal(s.finales, 0);
  assert.equal(Math.max(...Object.values(roles).map(([, pay]) => pay)), 15);
  playGame(s, "replay", 0.98);
  assert.equal(s.intervalNet, 2382);
  s.points = 1000;
  s.stLamps = [1, 2, 2, 2];
  s.doubleNext = s.upperTicket = true;
  s.cherryStock = 2;
  s.penalty = 1;
  s.boxes = [{ tone: "max", reward: "max" }];
  const chain = s.chain;
  assert(start(s, "common", () => 0.98));
  assert.equal(s.spin?.betCost, 0);
  stop(s, 0);
  stop(s, 1);
  const next = restore(s);
  assert.equal(next.intervalNet, 2382);
  stop(next, 2);
  assert.equal(next.pay, 15);
  assert.equal(next.mode, "finale");
  assert.equal(next.intervalNet, null);
  assert.equal(next.bonusResult?.paid, 30);
  assert.equal(next.left, 5);
  assert.equal(next.chain, chain);
  assert.equal(next.finales, 1);
  assert.equal(next.points, 0);
  assert.equal(next.doubleNext, false);
  assert.equal(next.upperTicket, false);
  assert.deepEqual(next.stLamps, [0, 0, 0, 0]);
  assert.deepEqual(next.boxes, []);
  assert(!next.cherryStock && !next.parody && !next.penalty);
  assert.equal(restore(next).lastClip, "finale");
});

await test("2,386枚ちょうどで通常・CZ・ST・DUAL DRIVE・DUAL BONUSのいずれでも切断する", () => {
  for (const mode of ["normal", "cz", "rush", "legend", "bonus"] as const) {
    const s = mode === "rush" ? lastST(0) : initial();
    if (mode === "cz") playGame(s, "cz", 0.98);
    if (mode === "legend" || mode === "bonus") {
      playGame(s, "legend", 0.98);
      playGame(s, "miss", 0.98);
      finishDriveJudge(s);
      if (mode === "bonus") flyDrive(s, 0.4);
    }
    assert.equal(s.mode, mode);
    s.intervalNet = 2374;
    playGame(s, "common", 0.01);
    const t = restore(s);
    assert.equal(t.mode, "finale", mode);
    assert.equal(t.intervalNet, null);
    assert.equal(t.verdict, null);
    assert.equal(t.legend, null);
    assert.equal(t.judge, null);
    assert.equal(t.left, 5);
  }
});

await test("5Gはナビも中段チェリーの持ち越しもなし。実払出はライブと機械割に含め、次の有利区間とボーナス集計には含めない", () => {
  let s = initial();
  playGame(s, "finale", 0.01);
  const live = s.live;
  const meter = totalMeter(s.meters);
  const prefs = debugPreferences();
  for (const [i, role] of (
    ["redBell", "blueBell", "common", "middleCherry", "replay"] as const
  ).entries()) {
    prefs.force = role;
    assert(startDebug(s, prefs, () => 0.01));
    assert.equal(s.spin?.nav, null);
    assert.equal(s.spin?.event, "");
    assert.equal(s.spin?.points, null);
    assert.equal(s.left, 5 - i);
    assert(stopDebug(s, prefs, 0));
    s = restore(s);
    assert.equal(s.spin?.nav, null);
    assert(stopDebug(s, prefs, 1));
    assert(stopDebug(s, prefs, 2));
    assert.equal(s.pay, [1, 1, 15, 15, 0][i]);
    assert(!s.cherryStock && !s.parody && !s.penalty);
    assert.equal(s.intervalNet, null);
    assert.equal(s.upper, false);
    assert.equal(s.mode, "finale");
    assert.equal(s.left, 4 - i);
    s = restore(s);
  }
  const now = totalMeter(s.meters);
  assert.equal(now.games - meter.games, 5);
  assert.equal(now.spent - meter.spent, 15);
  assert.equal(now.paid - meter.paid, 32);
  assert.equal(now.bonusGames, meter.bonusGames);
  assert.equal(now.nav, meter.nav);
  assert.equal(liveNet(s), 17);
  assert.deepEqual(s.live, live);
  assert.equal(s.top, 0);
  assert(start(s, "common", () => 0.98));
  assert.equal(s.mode, "rush");
  assert(s.upper);
  assert.equal(s.left, 50);
  assert.equal(s.top, 1);
  assert.equal(s.intervalNet, 0);
  assert.equal(s.spin?.betCost, 0);
  s = restore(s);
  finish(s);
  assert.equal(s.intervalNet, 15);
  assert.equal(liveNet(s), 32);
  assert.equal(s.left, 49);
  s.intervalNet = 2374;
  playGame(s, "common", 0.98);
  assert.equal(s.finales, 2);
  assert.deepEqual(s.live, live);
});

await test("最終停止後、BETや復元では抽選せず、次の有効なレバーでだけ1/32のDUAL DRIVEを判定する", () => {
  const s = initial();
  playGame(s, "finale", 0.98);
  for (let i = 0; i < 5; i++) playGame(s, "miss", 0.98);
  assert(maxBet(s));
  assert.equal(s.mode, "finale");
  for (const roll of [0.03125, 0.03124]) {
    let t = restore(s);
    assert.equal(t.legends, 0);
    assert(start(t, "miss", () => roll));
    assert(!start(t, "miss", () => assert.fail("accepted twice")));
    assert.equal(t.mode, roll === 0.03125 ? "rush" : "legend");
    t = restore(t);
    finish(t);
    if (t.mode === "legend") {
      assert.equal(t.bonusNotice?.clip, "finale");
      assert.equal(t.legends, 1);
      assert.equal(t.meters[1].legend, 1);
      finishDriveJudge(t);
      assert.equal(t.left, 10);
    }
    assert.equal(t.intervalNet, -3);
  }
});

await test("−1,000枚以下の通常AT終了時は非有利1Gを挟む。次の通常1G目から天井と区間差枚を数える", () => {
  for (const net of [-997, -2000]) {
    let s = lastST(net);
    playGame(s, "miss", 0.98);
    s = restore(s);
    assert.equal(s.mode, "normal");
    assert.equal(s.intervalNet, null);
    assert.equal(s.ceiling, null);
    assert.equal(s.finales, 0);
    assert(start(s, "middleCherry", () => 0.2));
    s = restore(s);
    assert.equal(s.ceiling, null);
    assert.equal(s.spin?.event, "");
    finish(s);
    assert.equal(s.pay, 15);
    assert(!s.cherryStock && !s.pledge && !s.parody);
    assert.equal(s.intervalNet, 0);
    assert.equal(s.since, 0);
    assert.equal(s.ceiling, null);
    playGame(s, "miss", 0.98);
    assert.equal(s.since, 1);
    assert.equal(s.ceiling, 850);
    assert.equal(s.intervalNet, -3);
  }
});

await test("大幅マイナスでも初回ST失敗・和楽器失敗の短縮天井と上位引き戻しを保護する", () => {
  for (const path of ["intro", "extra", "upper"]) {
    const s = lastST(-1500);
    if (path === "intro") s.phase = "intro";
    if (path === "extra") {
      s.mode = "extra";
      s.phase = "";
      s.left = 0;
    }
    if (path === "upper") s.upper = true;
    playGame(s, "miss", 0.98);
    const t = restore(s);
    assert.equal(t.mode, "normal", path);
    assert.equal(t.intervalNet, -1503, path);
    assert.equal(
      t.ceiling,
      path === "extra" ? 250 : path === "intro" ? 600 : 850,
    );
    assert.equal(t.returning, path === "upper");
  }
});

await test("旧セーブでは残高を保って差枚を開始し、旧10G中の押し順と先決めの行き先を引き継がない", () => {
  const s = initial();
  playGame(s, "miss", 0.98);
  function legacy() {
    const saved = { ...s, finaleDrive: true };
    Reflect.deleteProperty(saved, "intervalNet");
    return readTransfer(malformed({ s: saved })).s;
  }
  assert.equal(legacy().coins, s.coins);
  assert.equal(legacy().intervalNet, 0);
  playGame(s, "finale", 0.98);
  assert(start(s, "redBell", () => 0.98));
  s.left = 9;
  s.spin!.nav = s.spin!.answer!.order;
  const t = legacy();
  assert.equal(t.left, 5);
  assert.equal(t.spin?.nav, null);
  assert.equal(t.intervalNet, null);
  finish(t);
  while (t.left) playGame(t, "miss", 0.98);
  playGame(t, "miss", 0.98);
  assert.equal(t.mode, "rush");
  assert(!Object.hasOwn(t, "finaleDrive"));
});

await test("区間差枚の不正な値や非有利区間へのナビ混入を拒否する", () => {
  const s = initial();
  for (const intervalNet of [2386, 0.5, "0", null])
    assert.throws(() => readTransfer(malformed({ s: { ...s, intervalNet } })));
  playGame(s, "finale", 0.98);
  assert(start(s, "blueBell", () => 0.98));
  s.spin!.nav = s.spin!.answer!.order;
  assert.throws(() => readTransfer(malformed({ s })));
});

await test("確定画面と青7の枚数決定中も払出後に切断し、次の区間に未決のJUDGEや上乗せを残さない", () => {
  for (const path of ["judge", "blue"] as const) {
    const s = initial();
    if (path === "judge") playGame(s, "judge", 0.98);
    else enterBonus(s, "blue");
    s.intervalNet = 2374;
    playGame(s, "common", 0.98);
    const t = restore(s);
    assert.equal(t.mode, "finale");
    assert.equal(t.bonusNotice, null);
    assert.equal(t.amount, null);
    assert.equal(t.amountResult, null);
    assert.equal(t.judge, null);
    assert.equal(totalMeter(t.meters).judging, 0);
    assert.equal(totalMeter(t.meters).hits, t.hits);
    assert.equal(t.hits, path === "judge" ? 0 : 1);
    assert.equal(t.pay, 15);
  }
});

await test("初回STで見送ったマイナス切断は予約せず、次回のAT終了時の差枚で判定する", () => {
  for (const recovered of [false, true]) {
    const s = lastST(-1100);
    s.phase = "intro";
    playGame(s, "miss", 0.98);
    assert.equal(s.intervalNet, -1103);
    enterBonus(s, "double");
    for (let i = 0; i < 11; i++) playGame(s, "common", 0.98);
    while (s.mode === "bonus") {
      assert(start(s, "bell", () => 0.98));
      finish(s, recovered ? s.spin!.nav! : [0, 1, 2]);
    }
    for (let i = 0; i < 60 && s.mode === "rush"; i++) playGame(s, "miss", 0.98);
    assert.equal(s.mode, "normal");
    if (recovered)
      assert.equal(s.intervalNet, -1103 - 6 + (11 + 14) * 12 - 60 * 3);
    else assert.equal(s.intervalNet, null);
  }
});

await test("ボーナス消化は続け、最後のベルの実差枚で早期完走と1,000ptの処理を分ける", () => {
  for (const upper of [false, true])
    for (const net of [1999, 2000]) {
      const s = initial();
      enterBonus(s, "double");
      s.intervalNet = net - 24;
      s.left = 30;
      s.phase = "st";
      s.upper = upper;
      s.points = 1000;
      playGame(s, "bell", 0.98);
      assert.equal(s.mode, "bonus");
      assert.equal(s.left, 15);
      playGame(s, "bell", 0.98);
      const t = restore(s);
      assert.equal(t.bonusResult?.paid, 30);
      assert.equal(t.mode, net === 2000 ? "finale" : upper ? "rush" : "extra");
      assert.equal(t.intervalNet, net === 2000 ? null : net);
      assert.equal(t.extra, Number(net < 2000 && !upper));
      assert.equal(t.left, net === 2000 ? 5 : upper ? 50 : 8);
    }
});

await test("STと各CZで＋2,000枚に到達したら次の当選より完走を優先する", () => {
  for (const flag of ["rush", "cz", "extra"] as const) {
    const s = flag === "rush" ? lastST(0) : initial();
    if (flag !== "rush") playGame(s, flag, 0.98);
    s.intervalNet = 1988;
    playGame(s, "common", 0.98);
    assert.equal(restore(s).mode, "finale");
    assert.equal(s.legends, 0);
  }
});

await test("残り枚数の80%で完走保証。投入で条件を外れても復元後の押し順ミスでも保証し、再演しない", () => {
  let s = initial();
  playGame(s, "legend", 0.98);
  playGame(s, "miss", 0.98);
  finishDriveJudge(s);
  flyDrive(s, 0.4);
  s.left = 500;
  delete s.finaleLocked;
  s.intervalNet = 1973;
  playGame(s, "common", 0.98);
  assert.equal(s.intervalNet, 1985);
  assert.equal(s.finaleLocked, undefined);
  s.intervalNet = 1974;
  playGame(s, "common", 0.98);
  assert.equal(s.intervalNet, 1986);
  assert.equal(s.finaleLocked, true);
  playGame(s, "miss", 0.98);
  assert.equal(s.intervalNet, 1983);
  s = restore(s);
  assert(s.finaleLocked);
  while (s.mode === "bonus") {
    borrow(s);
    assert(start(s, "bell", () => 0.01));
    const order = s.spin!.nav!;
    if (s.left <= 15) {
      assert.equal(s.spin!.repeat, false);
      s = restore(s);
    }
    finish(s, [order[1], order[0], order[2]]);
    assert.equal(s.pay, 1);
  }
  assert.equal(s.mode, "finale");
  assert.equal(s.bonusResult?.kind, "legend");
  assert.equal(s.finaleLocked, undefined);
  assert.equal(s.legends, 1);
  for (let i = 0; i < 5; i++) playGame(s, "miss", 0.98);
  playGame(s, "miss", 0.98);
  assert(s.upper);
  assert.equal(s.mode, "rush");
  assert.equal(s.extra, 0);
});

await test("DUAL BONUSの最終ベルで＋2,000枚になると再演に当選する出目でも完走する", () => {
  const s = initial();
  playGame(s, "legend", 0.98);
  playGame(s, "miss", 0.98);
  finishDriveJudge(s);
  flyDrive(s, 0.4);
  s.left = 15;
  s.intervalNet = 1988;
  playGame(s, "bell", 0.01);
  assert.equal(s.mode, "finale");
  assert.equal(s.legends, 1);
  assert.equal(s.bonusResult?.kind, "legend");
});

await test("通常時やフィナーレへ完走保証を持ち込むセーブを拒否する", () => {
  const s = initial();
  for (const mode of ["normal", "finale"]) {
    if (mode === "finale") playGame(s, "finale", 0.98);
    assert.throws(() =>
      readTransfer(malformed({ s: { ...s, finaleLocked: true } })),
    );
  }
});

await test("＋2,000枚を超えても消化途中なら続行し、保証がなければ最終ベルの取りこぼしを反映する", () => {
  const s = initial();
  enterBonus(s, "double");
  s.intervalNet = 1988;
  s.left = 30;
  playGame(s, "bell", 0.98);
  assert.equal(s.intervalNet, 2000);
  assert.equal(s.mode, "bonus");
  assert.equal(s.finaleLocked, undefined);
  assert(start(s, "bell", () => 0.98));
  const [a, b, c] = s.spin!.nav!;
  finish(s, [b, a, c]);
  assert.equal(s.intervalNet, 1998);
  assert.equal(s.mode, "rush");
});

await test("和楽器成功の精算後が＋999枚なら継続、＋1,000枚なら準備中1Gの後に新しい区間で上位を抽選", () => {
  for (const net of [999, 1000])
    for (const roll of [0, 0.98]) {
      let s = initial();
      playGame(s, "extra", 0.98);
      playGame(s, "miss", 0.98);
      s.run = { part: 3, clear: false, locked: true, drive: false };
      s.intervalNet = net - 12;
      playGame(s, "common", 0.98);
      s = restore(s);
      assert.equal(s.verdict?.kind, "upper");
      assert.equal(s.finales, 0);
      if (net === 999) {
        assert.equal(s.intervalNet, net);
        assert.equal(s.left, 50);
        assert(s.upper);
        continue;
      }
      assert.equal(s.intervalNet, null);
      assert.equal(s.left, 1);
      assert.equal(s.upper, false);
      assert(start(s, "bell", () => roll));
      assert.equal(s.spin?.nav, null);
      assert.equal(s.spin?.verdict?.kind, "upper");
      s = restore(s);
      finish(s);
      s = restore(s);
      assert.equal(s.intervalNet, null);
      assert.equal(s.left, 0);
      assert.equal(s.top, 0);
      assert(start(s, "miss", () => roll));
      assert(s.upper);
      assert.equal(s.intervalNet, 0);
      assert.equal(s.mode, roll ? "rush" : "legend");
      assert.equal(s.left, roll ? 50 : 10);
      assert.equal(s.top, 1);
      assert.equal(restore(s).mode, s.mode);
    }
});

await test("和楽器のV保証でも準備中を経由し、切断前のストックは破棄する", () => {
  const s = lastST(1003);
  s.points = 1000;
  s.upperTicket = true;
  s.doubleNext = true;
  s.stLamps = [1, 2, 1, 2];
  playGame(s, "miss", 0.98);
  assert.equal(s.intervalNet, null);
  assert.equal(s.extra, 1);
  assert.equal(totalMeter(s.meters).extraClear, 1);
  assert.equal(s.doubleNext, false);
  assert.deepEqual(s.stLamps, [0, 0, 0, 0]);
  assert.equal(s.verdict?.kind, "upper");
  for (const bad of [
    { left: 2 },
    { resume: 50 },
    { phase: "main" },
    { upper: true },
    { upperTicket: true },
  ])
    assert.throws(() => readTransfer(malformed({ s: { ...s, ...bad } })));
});

await test("和楽器で確定したDUAL DRIVEは＋1,999枚まで同一区間で開始し、＋2,000枚では完走優先", () => {
  for (const net of [999, 1000, 1999, 2000]) {
    const s = initial();
    playGame(s, "extra", 0.98);
    playGame(s, "miss", 0.98);
    s.run = { part: 3, clear: false, locked: true, drive: true };
    s.intervalNet = net - 12;
    playGame(s, "common", 0.98);
    const saved = restore(s);
    assert.equal(saved.mode, net === 2000 ? "finale" : "legend");
    assert.equal(saved.intervalNet, net === 2000 ? null : net);
    assert.equal(saved.legends, Number(net < 2000));
    if (net < 2000) {
      assert.equal(saved.verdict?.kind, "legend");
      playGame(saved, "miss", 0.98);
      assert.equal(saved.legends, 1);
      assert.equal(saved.intervalNet, net - 3);
    }
  }
});

await test("和楽器のV保証でDUAL DRIVE当選なら＋1,000枚でも準備中を挟まず権利を使う", () => {
  const s = lastST(1003);
  s.points = 1000;
  s.upperTicket = true;
  assert(start(s, "miss", () => 0.98));
  s.spin!.ticketDrive = true;
  finish(s);
  assert.equal(s.intervalNet, 1000);
  assert.equal(s.mode, "legend");
  assert.equal(s.legends, 1);
  assert.equal(s.upperTicket, false);
  assert.equal(totalMeter(s.meters).extraClear, 1);
});

await test("和楽器の自然成功で1/32を引いた場合だけ準備中を省く", () => {
  for (const roll of [0.03124, 0.03125]) {
    const s = initial();
    playGame(s, "extra", 0.98);
    playGame(s, "miss", 0.98);
    s.run = { part: 3, clear: false, locked: true, drive: false };
    s.intervalNet = 1500;
    playGame(s, "", roll);
    assert.equal(s.mode, roll < 1 / 32 ? "legend" : "rush");
    assert.equal(s.intervalNet === null, roll >= 1 / 32);
  }
});
