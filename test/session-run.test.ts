import assert from "node:assert/strict";
import test from "node:test";
import { startDebug, stopDebug } from "../src/debug/draw.ts";
import { debugPreferences } from "../src/debug/preferences.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { prepareCZ } from "../src/engine/session-cz.ts";
import { revealPositions } from "../src/engine/reels.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { restoreGameState } from "../src/save-state.ts";
import {
  beforeSettlement,
  displayedScene,
  holdScene,
} from "../src/scene-view.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import { summary } from "../src/transfer.ts";
import { snapshot } from "./support.ts";

function session(left = 8, high = false): GameState {
  return { ...initial(), mode: "cz", left, high };
}
function turn(s: GameState, role: Flag, r = 0.99) {
  assert(start(s, role, () => r));
  for (const i of [0, 1, 2]) assert(stop(s, i));
}
await test("最終パートの引き継ぎ要約は次のレバーまで当落を伏せ、精算は一度だけ", () => {
  for (const won of [false, true]) {
    const s = session(1);
    prepareCZ(s, { kind: "cz", game: 8, result: won ? "now" : "miss" });
    if (!won) turn(s, "miss");
    assert(start(s, "miss", () => 0.99));
    stop(s, 0);
    stop(s, 1);
    const before = beforeSettlement(s);
    stop(s, 2);
    holdScene(s, before);
    assert.equal(s.verdict?.won, won);
    const saved = readTransfer(writeTransfer(snapshot(s))).s;
    assert.deepEqual(saved.verdict, s.verdict);
    for (const state of [s, saved]) {
      assert.equal(state.at, Number(won));
      assert.equal(displayedScene(state).at, 0);
      assert(summary(state).includes("ライブRUSH 0 回"));
      assert(start(state, "miss", () => 0.99));
      delete state.scene;
      assert.equal(displayedScene(state).at, Number(won));
      assert(summary(state).includes("ライブRUSH " + Number(won) + " 回"));
    }
  }
});
await test("ハズレでも突破、共通ベルとリプレイは12ポイント優遇。次のレバーで進行", () => {
  for (const high of [true, false]) {
    const rate = high ? 0.56433 : 0.366;
    for (const role of ["miss", "bell", "common", "replay"] as const) {
      const s = session(8, high);
      const limit =
        rate + Number(role === "common" || role === "replay") * 0.12;
      turn(s, role, limit);
      assert.equal(s.run?.clear, false);
      turn(s, role, limit - 0.00001);
      assert.equal(s.run?.part, 0);
      assert.equal(s.run?.clear, true);
      assert(start(s, "miss", () => 0.99));
      assert.equal(s.run?.part, 1);
    }
  }
});
await test("残り0Gは入賞で延長。レア役の保証を復元し、ハズレでも完走する", () => {
  for (const [role, last] of [
    ["cherry", "miss"],
    ["melon", "bell"],
    ["chance", "miss"],
  ] as const) {
    let s = session(1);
    turn(s, "miss");
    for (const pay of ["common", "replay"] as const) {
      turn(s, pay);
      assert.equal(s.mode, "cz");
      assert.equal(s.left, 0);
    }
    const other = restoreGameState(structuredClone(s));
    turn(other, role, 0.25);
    assert(other.run?.clear && !other.run.locked);
    // A bell with a stop order saves the session no more than a miss does.
    turn(other, last);
    assert.equal(other.mode, "normal");
    turn(s, role, 0.24999);
    for (let part = 1; part <= 3; part++) {
      s = restoreGameState(structuredClone(s));
      assert(s.run?.locked);
      turn(s, "miss");
      assert.equal(s.run?.part, part);
      assert(s.run?.clear);
    }
    assert.equal(s.bonusType, "opening");
    assert.deepEqual(s.verdict?.won && s.verdict.session, { kind: "cz" });
    assert(start(s, "bell"));
    assert.deepEqual(s.positions, revealPositions());
    assert.equal(s.left, 100);
  }
});
await test("中段チェリーのDUAL DRIVE抽選は完走まで保持し、途中のハズレの出目を変えない", () => {
  for (const roll of [0.12499, 0.125]) {
    const s = session();
    turn(s, "middleCherry", roll);
    for (let i = 0; i < 4; i++) turn(s, "miss");
    assert.equal(s.lastRole, "miss");
    assert.equal(s.verdict?.kind, roll < 0.125 ? "legend" : "judge");
  }
});

await test("天井直前でも予約した再挑戦・延長終了を優先する", () => {
  for (const overtime of [true, false]) {
    const s = session();
    s.setting = 7;
    s.ceiling = 250;
    s.since = 249;
    prepareCZ(s, { kind: "cz", game: 8, result: "miss", overtime });
    turn(s, "miss");
    assert.equal(s.mode, overtime ? "normal" : "cz");
    assert.equal(s.left, 0);
    assert.equal(s.run?.clear, false);
  }
});

await test("通常・超・和楽器の突入Gは強レア役も精算のみ。再読み込み後も8Gを残して次レバーから判定", () => {
  for (const kind of ["cz", "high", "extra"] as const) {
    let s = initial();
    turn(s, kind);
    assert(start(s, "strong"));
    assert(stop(s, 1));
    s = restoreGameState(structuredClone(s));
    assert(stop(s, 2));
    assert(stop(s, 0));
    assert.equal(s.pay, 1);
    assert.equal(s.run, undefined);
    assert.equal(s.left, 8);
    assert.equal(s.verdict, null);
    s = restoreGameState(structuredClone(s));
    turn(s, "miss");
    assert.equal(s.left, 7);
    assert.deepEqual(s.run, {
      part: 0,
      clear: false,
      locked: false,
      drive: false,
    });
  }
});

await test("セッション突入直後の目盛り予約を保留し、各停止と精算後に復元する", () => {
  for (const kind of ["cz", "high", "extra"] as const) {
    for (const force of ["practiceBlue", "fullCombo", "excellent"] as const) {
      let s = initial();
      turn(s, kind);
      turn(s, "miss");
      const prefs = debugPreferences({ debug: { force } });
      assert(startDebug(s, prefs, () => 0.99));
      assert.equal(prefs.force, force);
      assert.equal(s.run?.part, 0);
      assert.throws(
        () => restoreGameState({ ...s, run: undefined }),
        /missing session progress/,
      );
      for (const i of [0, 1, 2]) {
        s = restoreGameState(structuredClone(s));
        assert(stopDebug(s, prefs, i));
      }
      s = restoreGameState(structuredClone(s));
      assert.equal(s.left, 7);
      assert.equal(prefs.force, force);
    }
  }
});

await test("旧デバッグ保存の目盛り付き練習への移行は各停止から精算できる", () => {
  for (const kind of ["cz", "high", "extra"] as const) {
    let s = initial();
    turn(s, kind);
    turn(s, "miss");
    assert(start(s, "practiceBlue", () => 0.99));
    for (const i of [0, 1, 2]) {
      s = restoreGameState(structuredClone(s));
      assert(stop(s, i));
    }
    s = restoreGameState(structuredClone(s));
    assert.equal(s.mode, "normal");
    assert.deepEqual(s.cue?.course?.marks, [1]);
  }
});

await test("通常時の目盛り予約は次のレバーで一度だけ使う", () => {
  const s = initial();
  const prefs = debugPreferences({ debug: { force: "practiceBlue" } });
  assert(startDebug(s, prefs, () => 0.99));
  assert.equal(prefs.force, "");
  assert.deepEqual(s.spin?.cue?.course?.marks, [1]);
});
