import assert from "node:assert/strict";
import { test } from "node:test";
import { borrow, initial, start, stop } from "../src/engine/game.ts";
import type { Flag, GameState, Spin } from "../src/engine/types.ts";
import { IntervalAudit } from "../tools/interval-audit.ts";

// Inject a broken result just before the simulator checks it. No debug
// completion flag or preloaded interval balance bypasses the audit.
function session() {
  const audit = new IntervalAudit(131071);
  const s = initial();
  function play(
    flag: Flag,
    corrupt?: {
      lever?: Partial<GameState>;
      spin?: Partial<Spin>;
      stop?: Partial<GameState>;
    },
  ) {
    borrow(s);
    const coins = s.coins;
    assert(start(s, flag, () => 0.98));
    const spin = s.spin;
    assert(spin);
    Object.assign(s, corrupt?.lever);
    Object.assign(spin, corrupt?.spin);
    audit.start(s, spin);
    for (const reel of spin.nav ?? [0, 1, 2]) assert(stop(s, reel));
    Object.assign(s, corrupt?.stop);
    audit.settle(s, spin, s.coins - coins);
  }
  return { audit, s, play };
}

function nearLimit() {
  const run = session();
  run.play("bell");
  for (let i = 0; i < 198; i++) run.play("common");
  assert.equal(run.s.intervalNet, 2374);
  return run;
}

await test("測定中に＋2,386枚での切断漏れ、フィナーレの延長、特典の持ち越しを検出する", () => {
  assert.throws(
    () => nearLimit().play("miss", { stop: { intervalNet: null } }),
    /切断条件を満たす前/,
  );
  const late = nearLimit();
  assert.throws(
    () => late.play("common", { stop: { mode: "normal", intervalNet: 2386 } }),
    /設定1 シード131071 200G目 .*2386枚.*即切断/,
  );
  assert.throws(
    () => nearLimit().play("common", { stop: { left: 6 } }),
    /フィナーレ5G.*6G/,
  );
  assert.throws(
    () => nearLimit().play("common", { stop: { points: 1 } }),
    /ポイント/,
  );
});

await test("測定が非有利区間内で終わっても集計でき、ナビと上位直行漏れを検出する", () => {
  const { s, audit, play } = nearLimit();
  play("common");
  play("middleCherry");
  audit.finish(s);
  assert.equal(audit.maxInterval, 2386);
  for (let i = 0; i < 4; i++) play("miss");
  audit.finish(s);
  assert.throws(() => play("miss", { lever: { upper: false } }), /直行/);
  const guided = nearLimit();
  guided.play("common");
  assert.throws(
    () => guided.play("bell", { spin: { nav: [0, 1, 2] } }),
    /押し順ナビ/,
  );
});

await test("AT終了時に−1,000枚以下なら切断漏れと短縮天井の消失を区別する", () => {
  function lastST(first: boolean) {
    const run = session();
    for (let i = 0; i < 332; i++) run.play("miss");
    run.play("at");
    Object.assign(run.s, {
      mode: "rush",
      phase: first ? "intro" : "st",
      left: 1,
      bonusType: "",
      verdict: null,
    });
    return run;
  }
  const { audit, play, s } = lastST(false);
  play("miss");
  play("common");
  play("miss");
  audit.finish(s);
  assert.equal(audit.lossCuts, 1);
  assert.equal(s.intervalNet, -3);
  assert.throws(
    () => lastST(false).play("miss", { stop: { intervalNet: -1002 } }),
    /マイナス切断/,
  );
  assert.throws(
    () => lastST(true).play("miss", { stop: { ceiling: null } }),
    /短縮天井/,
  );
});

await test("測定中にCZでの早期完走漏れとボーナス中の保証消失を検出する", () => {
  const early = session();
  for (let i = 0; i < 166; i++) early.play("common");
  early.play("cz");
  assert.throws(() => early.play("common", { stop: { mode: "cz" } }), /即切断/);
  const locked = session();
  for (let i = 0; i < 193; i++) locked.play("common");
  assert.throws(
    () => locked.play("at", { stop: { finaleLocked: undefined } }),
    /完走保証/,
  );
});

await test("和楽器成功後の準備中は1Gだけ。準備中の払い出しを次の差枚から除く", () => {
  function success() {
    const run = session();
    for (let i = 0; i < 85; i++) run.play("common");
    run.play("extra");
    run.play("miss");
    run.s.run = { part: 3, clear: false, locked: true, drive: false };
    run.play("common");
    assert.equal(run.audit.upperCuts, 1);
    return run;
  }
  const { s, audit, play } = success();
  play("common");
  play("miss");
  assert.equal(s.intervalNet, -3);
  audit.finish(s);
  assert.throws(() => success().play("miss", { stop: { left: 1 } }), /準備中/);
});

await test("和楽器でDUAL DRIVEが決まった場合は準備中への誤切断を検出する", () => {
  function ready() {
    const run = session();
    for (let i = 0; i < 85; i++) run.play("common");
    run.play("extra");
    run.play("miss");
    run.s.run = { part: 3, clear: false, locked: true, drive: true };
    return run;
  }
  const { s, audit, play } = ready();
  play("common");
  assert.equal(audit.upperCuts, 0);
  audit.finish(s);
  assert.throws(
    () => ready().play("common", { stop: { mode: "rush", intervalNet: null } }),
    /DUAL DRIVE確定権利/,
  );
});

await test("V保証でDUAL DRIVEに当選したのに和楽器の演奏に進む誤りを検出する", () => {
  function ready() {
    const run = session();
    for (let i = 0; i < 85; i++) run.play("common");
    Object.assign(run.s, {
      mode: "rush",
      phase: "main",
      left: 1,
      points: 1000,
      upperTicket: true,
    });
    return run;
  }
  const spin = { ticketDrive: true };
  const { s, audit, play } = ready();
  play("miss", { spin });
  assert.equal(s.mode, "legend");
  audit.finish(s);
  assert.throws(
    () => ready().play("miss", { spin, stop: { mode: "extra" } }),
    /DUAL DRIVE確定権利/,
  );
});
