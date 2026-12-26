import assert from "node:assert/strict";
import test from "node:test";
import { startDebug, stopDebug } from "../src/debug/draw.ts";
import { describe } from "../src/debug/draw-plans.ts";
import { debugPreferences } from "../src/debug/preferences.ts";
import { initial, maxBet } from "../src/engine/game.ts";
import { openJudge } from "../src/engine/live-judge.ts";
import type { GameState } from "../src/engine/types.ts";
import {
  drawPremiere,
  isPremiere,
  premiereIds,
  bonusPicture,
  curtainPicture,
  recordPicture,
} from "../src/premiere.ts";
import { restoreGameState } from "../src/save-state.ts";
import { fixTalkDraw } from "./support.ts";

const reload = (s: GameState) => restoreGameState(structuredClone(s));
// The lever that announces an ordinary live bonus.
function announce(details: Record<string, string>) {
  const s = initial();
  const debug = debugPreferences({
    debug: { force: "judge", details: describe("judge", details).data },
  });
  assert(startDebug(s, debug, () => 0.98));
  assert.equal(s.premiere, undefined);
  for (const reel of s.spin?.nav ?? [0, 1, 2])
    assert(stopDebug(s, debug, reel));
  delete s.scene;
  if (!s.replay) assert(maxBet(s));
  assert(startDebug(s, debug, () => 0.98));
  return { s, debug };
}

await test("告知絵は当選を告知したレバーで一度だけ選び、停止と再読込では選び直さない", (t) => {
  t.after(fixTalkDraw(0).restore);
  for (const kind of ["bonus", "double", "blue"]) {
    const { s, debug } = announce({ kind });
    assert.equal(s.bonusNotice?.kind, "judge");
    assert.equal(s.premiere, premiereIds[0], kind);
    for (const reel of s.spin?.nav ?? [0, 1, 2]) {
      assert.equal(reload(s).premiere, s.premiere);
      assert(stopDebug(s, debug, reel));
    }
    delete s.scene;
    assert(openJudge(s));
    assert.equal(s.premiere, undefined);
  }
});

await test("告知のない回転と、別の入り方を持つ告知では選ばない", () => {
  const s = initial();
  drawPremiere(s);
  assert.equal(s.premiere, undefined);
  for (const kind of ["drive", "legend", "opening"]) {
    const other = Object.assign(initial(), {
      bonusNotice: { kind },
      premiere: "studio",
    });
    drawPremiere(other);
    assert.equal(other.premiere, undefined, kind);
  }
});

await test("告知は全設定で全絵が出る。ソロは全体の半分で、奇偶は7対3", () => {
  for (const [setting, normal, mel, nagi, studio, plush, dream] of [
    [1, 470, 350, 150, 20, 8, 2],
    [2, 460, 150, 350, 25, 12, 3],
    [3, 450, 350, 150, 30, 15, 5],
    [4, 400, 150, 350, 50, 30, 20],
    [5, 370, 350, 150, 60, 40, 30],
    [6, 340, 150, 350, 70, 50, 40],
  ] as const) {
    const count = { normal: 0, mel: 0, nagi: 0, studio: 0, plush: 0, dream: 0 };
    for (let i = 0; i < 1000; i++)
      count[bonusPicture(setting, () => (i + 0.5) / 1000) ?? "normal"]++;
    assert.deepEqual(count, { normal, mel, nagi, studio, plush, dream });
  }
});

await test("終演の確定絵は設定4・5・6で6%・9%・12%のいずれか1枚", () => {
  for (const setting of [0, 1, 2, 3, 4, 5, 6, 7] as const) {
    const count = { parade: 0, toys: 0, chalk: 0, normal: 0 };
    for (let i = 0; i < 100; i++) {
      const roll = () => i / 100;
      count[curtainPicture(setting, roll) ?? "normal"]++;
      if (setting === 0 || setting === 7)
        assert.equal(bonusPicture(setting, roll), undefined);
    }
    const parade = setting >= 4 && setting <= 6 ? 6 : 0;
    const toys = setting === 5 || setting === 6 ? 3 : 0;
    const chalk = setting === 6 ? 3 : 0;
    assert.deepEqual(count, {
      parade,
      toys,
      chalk,
      normal: 100 - parade - toys - chalk,
    });
  }
});

await test("通常絵の指定と中段チェリーの告知では示唆を出さない", () => {
  const { s } = announce({ kind: "bonus", premiere: "none" });
  assert.equal(s.premiere, undefined);
  assert.deepEqual(s.pictures?.counts, { bonus: 1 });
  s.scene = {
    mode: s.mode,
    phase: s.phase,
    since: s.since,
    upper: s.upper,
    bonusType: s.bonusType,
    left: s.left,
    pledge: true,
  };
  drawPremiere(s, "dream");
  assert.equal(s.premiere, undefined);
  assert.deepEqual(s.pictures?.counts, { bonus: 1 });
});

await test("直近10件を超えても累計を残し、不正な絵や回数だけを捨てる", () => {
  const s = initial();
  for (let i = 1; i <= 12; i++) recordPicture(s, "nagi", ++s.games);
  const log = reload(s).pictures!;
  assert.equal(log.counts.nagi, 12);
  assert.equal(log.recent.length, 10);
  assert.equal(log.recent.at(-1)?.g, 3);
  Object.assign(s.pictures!.counts, { chalk: -1, mel: 2.5, valueOf: 1 });
  Object.assign(s.pictures!.recent[0], { id: "valueOf" });
  assert.deepEqual(reload(s).pictures, {
    counts: { nagi: 12 },
    recent: log.recent.slice(1),
  });
});

await test("デバッグは5種と通常を指定でき、未知の値は絵だけを外す", (t) => {
  t.after(fixTalkDraw(0.999).restore);
  for (const premiere of premiereIds) {
    const { s } = announce({ kind: "bonus", premiere });
    assert.equal(s.premiere, premiere);
    assert.deepEqual(reload(s).pictures?.counts, { [premiere]: 1 });
    const old = reload(Object.assign(structuredClone(s), { premiere: "gone" }));
    assert.equal(old.premiere, undefined);
    assert.deepEqual(old.bonusNotice, s.bonusNotice);
    assert.equal(old.coins, s.coins);
  }
  assert(!isPremiere("toString"));
  const away = Object.assign(initial(), { premiere: "dream" });
  assert.equal(reload(away).premiere, undefined);
});
