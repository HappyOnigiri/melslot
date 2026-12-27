import assert from "node:assert/strict";
import test from "node:test";
import { existsSync } from "node:fs";
import { beforeSettlement, holdScene } from "../src/scene-view.ts";
import type { Flag, GameState } from "../src/engine/types.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { practiceEntry } from "../src/engine/practice.ts";
import { startLegend } from "../src/engine/legend.ts";
import { resetSeat } from "../src/engine/seat.ts";
import { lengths } from "../src/engine/parody-lengths.ts";
import { restoreGameState } from "../src/save-state.ts";
import { talks } from "../src/talks.ts";
import { setSkills } from "../src/debug/skills.ts";
import { prizes } from "../src/prizes/catalog.ts";
import { chapters } from "../src/album/chapters.ts";
import { photos } from "../src/album/catalog.ts";
import { talkPhotos, premiumPhotos } from "../src/album/scenes.ts";
import { collect, collectionGoals } from "../src/album/progress.ts";
import {
  amountGoal,
  arrivals,
  finalPhoto,
  judgeGoals,
  pauseForPhoto,
  spinScenes,
} from "../src/album/goals.ts";

await test("全写真が一度ずつ掲載され、対応する会話、カットと回想がある", () => {
  const ids = chapters.flatMap((chapter) => [...chapter.ids]);
  assert.equal(ids.length, 126);
  assert.equal(photos.size, ids.length);
  assert.deepEqual(new Set(ids), new Set(photos.keys()));
  for (const p of photos.values()) {
    assert(existsSync("public/" + p.image), p.image);
    assert(p.memory && p.goal && p.title);
    assert(!/？？？/.test(p.title + p.goal));
  }
  for (const [talk, id] of talkPhotos)
    assert(talks.has(talk) && photos.has(id), talk);
});
await test("各プレミアは未解除の初回に停止、最終ゲームだけが写真の対象", () => {
  const s = initial();
  const valid = (id: string): id is keyof typeof premiumPhotos =>
    Object.hasOwn(premiumPhotos, id);
  for (const id of Object.keys(lengths)) {
    assert(valid(id));
    s.parody = { id, turn: 1, route: "normal" };
    assert(pauseForPhoto(s));
    assert.equal(finalPhoto(s), undefined);
    s.parody.turn = lengths[id];
    assert.equal(finalPhoto(s), premiumPhotos[id]);
    collect(s, [premiumPhotos[id]]);
    s.parody.turn = 1;
    assert(!pauseForPhoto(s));
  }
  assert.equal(s.album?.unlocked.length, 15);
});
await test("台移動と復元は取得・既読を引き継ぎ、存在しない新着を拒否", () => {
  const s = initial();
  assert.deepEqual(collect(s, [21, 21, 22]), [21, 22]);
  s.album!.unread.shift();
  const next = resetSeat(restoreGameState(structuredClone(s)));
  assert.deepEqual(next.album, s.album);
  assert.deepEqual(collect(next, [21]), []);
  next.album!.unread.push(23);
  assert.throws(() => restoreGameState(next), /invalid album/);
});
await test("最大レベルを一つ残したときと最後の景品を交換する前はコンプリートしない", () => {
  const s = initial();
  setSkills(s, true);
  s.prizes = {
    owned: prizes.map((p) => p.id),
    paid: {},
    equipped: {},
    spent: 0,
  };
  assert.deepEqual(collectionGoals(s), [16, 18, 45, 46]);
  s.skills!.levels.waitCut = 4;
  s.prizes.owned.pop();
  assert.deepEqual(collectionGoals(s), [16, 18]);
});
await test("必殺技9種類の発動、成功と失敗は個別に判定", () => {
  for (const move of [1, 2, 3, 4, 5, 6, 7, 8, 9] as const) {
    const s = initial();
    assert(start(s, "miss", () => 0.98));
    delete s.spin!.talk;
    delete s.spin!.boostTalk;
    s.mode = "rush";
    s.phase = "st";
    s.hold = { left: 1, total: 3, story: "count", move, part: 0 };
    const id = 72 + (move - 1) * 2;
    assert.deepEqual(spinScenes(s), [id]);
    collect(s, [id]);
    assert(!pauseForPhoto(s));
    s.hold = null;
    s.spin!.verdict = { kind: "hold", story: "count", move, won: false };
    assert.deepEqual(spinScenes(s), []);
    s.spin!.verdict = {
      kind: "judge",
      clip: "bonus",
      story: "count",
      move,
      won: true,
    };
    assert.deepEqual(spinScenes(s), [id + 1]);
    assert(pauseForPhoto(s));
  }
});
await test("通常・超・和楽器の成功を分け、当選告知だけでは行き先を解除しない", () => {
  const s = initial();
  assert(start(s, "miss", () => 0.98));
  for (const [kind, id] of [
    ["cz", 9],
    ["high", 50],
    ["extra", 51],
  ] as const) {
    s.spin!.verdict = {
      won: true,
      kind: "judge",
      clip: "bonus",
      session: { kind },
    };
    assert.deepEqual(arrivals(s), [id]);
  }
});
await test("一回の上乗せ合計で青7とDUAL DRIVEを判定し再演は手動のみ", () => {
  const s = initial();
  s.amountResult = { kind: "blue", value: 490, last: 0 };
  assert.equal(amountGoal(s), undefined);
  s.amountResult.value = 500;
  assert.equal(amountGoal(s), 53);
  s.amountResult = null;
  startLegend(s);
  s.legend!.total = 1500;
  assert.equal(amountGoal(s), undefined);
  s.mode = "bonus";
  assert.equal(amountGoal(s), 54);
  for (const manual of [false, true]) {
    startLegend(s);
    s.album = { unlocked: [14], unread: [], repeat: true };
    assert.deepEqual(judgeGoals(s, manual), manual ? [14, 94] : [14]);
    assert.deepEqual(judgeGoals(s, true), [14]);
  }
});
await test("プレミアで隠れたDUAL BONUSの大きな上乗せは停止も解除もしない", () => {
  const s = initial();
  assert(start(s, "strong", () => 0.98));
  delete s.spin!.talk;
  delete s.spin!.boostTalk;
  s.mode = "bonus";
  s.bonusType = "legend";
  s.spin!.value = 300;
  assert.deepEqual(spinScenes(s), [93]);
  s.parody = { id: "shop", turn: 2, route: "mai" };
  assert.deepEqual(spinScenes(s), []);
  assert(!pauseForPhoto(s));
});

await test("課題曲の挑戦と決着を実際のレバーで分け、失敗中は次の練習を伏せる", () => {
  const play = (s: GameState, flag: Flag = "miss") => {
    assert(start(s, flag, () => 0.98));
    const ids = arrivals(s);
    delete s.scene;
    const before = beforeSettlement(s);
    for (const reel of [0, 1, 2]) assert(stop(s, reel));
    holdScene(s, before);
    return ids;
  };
  for (const [flag, id] of [
    ["songDrum", 34],
    ["songGuitar", 35],
    ["songDuo", 36],
  ] as const) {
    const s = initial();
    play(s, flag);
    for (let i = 0; i < 3; i++) assert.deepEqual(play(s), [id]);
    assert.deepEqual(play(s), [id + 13, 8]);
  }
  const s = initial();
  play(s, "retry16");
  for (let i = 0; i < 11; i++) play(s);
  assert.deepEqual(play(s), []);
  assert.deepEqual(play(s), [33]);
});
await test("練習初Gがプレミアに切り替わると、映らなかった練習は登録しない", () => {
  const s = initial();
  s.cue = practiceEntry("cz", false, () => 0.98);
  assert(start(s, "middleCherry", () => 0.98));
  assert.equal(s.parody?.id, "finale");
  assert.deepEqual(arrivals(s), []);
});
