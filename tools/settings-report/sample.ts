import assert from "node:assert/strict";
import { initial, borrow, start, stop } from "../../src/engine/game.ts";
import { openJudge, decideJudge } from "../../src/engine/live-judge.ts";
import { inPractice } from "../../src/engine/practice.ts";
import type { Setting } from "../../src/engine/settings.ts";

// Use the same lottery seed and play strategy as tools/simulate.ts.
export const seed = 1234567;
export function sample(setting: Setting, games: number) {
  assert(
    Number.isSafeInteger(games) && games > 0,
    "GAMES は正の整数で指定してください",
  );
  let state = seed ^ (setting << 28) || 1;
  function random() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  }
  const s = initial();
  s.setting = setting;
  let park = 0,
    boost = 0,
    practice = 0,
    song = 0,
    stamp = 0;
  for (let i = 0; i < games; i++) {
    openJudge(s);
    if (s.judge?.step === "ready") assert(decideJudge(s, random));
    borrow(s);
    assert(start(s, "", random) && s.spin);
    const { cue, stamps } = s;
    if (s.spin.park && s.spin.park.left === s.spin.park.total) park++;
    if (s.spin.boost) boost++;
    for (const reel of s.spin.nav ?? [0, 1, 2]) stop(s, reel);
    if (stamps === null && s.stamps !== null) stamp++;
    if (s.cue && !cue && inPractice(s.cue)) practice++;
    if (s.cue && !inPractice(s.cue) && (!cue || inPractice(cue))) song++;
  }
  const meter = s.meters[setting];
  assert(meter && meter.games === games);
  return {
    ...meter,
    park,
    boost,
    practice,
    song,
    stamp,
    extra: s.extra,
    top: s.top,
    finales: s.finales,
    legends: s.legends,
  };
}
