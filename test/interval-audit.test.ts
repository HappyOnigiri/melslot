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
