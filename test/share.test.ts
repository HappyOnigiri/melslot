import assert from "node:assert/strict";
import test from "node:test";
import { initial } from "../src/engine/game.ts";
import { buy } from "../src/skills/progress.ts";
import { exchange, unlockShop } from "../src/prizes/collection.ts";
import { restoreGameState } from "../src/save-state.ts";
import {
  greeting,
  isMilestone,
  queueMilestone,
} from "../src/share/milestones.ts";
import { score } from "../src/share/score.ts";

await test("めるのひと声は100万Gまで25回、以降は100万G単位", () => {
  const reached = [];
  for (let g = 0; g <= 3000000; g++) if (isMilestone(g)) reached.push(g);
  assert.deepEqual(reached, [
    1000,
    5000,
    ...[
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80,
      90, 100, 200, 300,
    ].map((n) => n * 10000),
  ]);
  assert.equal(greeting(1000).text, "すごーい！1000G達成！");
  assert.equal(greeting(1000000).text, "100万G！遊んでくれてありがと！");
  assert.equal(greeting(2000000).text, "200万G！やったねっ！");
  assert.equal(greeting(10000000).text, "1000万G！伝説だね！");
  assert.equal(greeting(100000000).text, "1億G！夢みたい！");
  assert.match(greeting(9999000000).text, /99億9900万G/);
});
await test("表示待ちの節目を保存し、未到達の数値と対象外の回転数は復元しない", () => {
  const s = initial();
  s.games = 1000;
  queueMilestone(s);
  s.games++;
  queueMilestone(s);
  assert.equal(restoreGameState(s).pendingShare, 1000);
  for (const pendingShare of [0, 999, 1001, 5000]) {
    assert.equal(
      restoreGameState({ ...s, pendingShare }).pendingShare,
      undefined,
    );
  }
});
await test("本文は遊技だけの差枚と5項目。スキルはレベルでなく種類を数える", () => {
  const s = initial();
  s.games = 701;
  s.totalIn = 1800;
  s.totalOut = 2580;
  s.loan = 500;
  s.coins = 1780;
  assert(buy(s, "waitCut"));
  assert(buy(s, "waitCut"));
  s.album = { unlocked: [1, 2], unread: [] };
  unlockShop(s);
  delete s.prizes!.tutorial;
  assert(exchange(s, "nagi"));
  assert(buy(s, "parkPromise"));
  assert.equal(s.coins, 380);
  assert.equal(
    score(s).text,
    [
      "🎰 スロットめるちゃも",
      "",
      "累計収支　+780枚",
      "総回転数　701G",
      "取得スキル　2/44種類",
      "獲得景品　1/35点",
      "実績解除　2/127件",
      "",
      "#スロットめるちゃも",
    ].join("\n"),
  );
  assert(!score(s).moon);
  s.totalOut = 0;
  assert.match(score(s).text, /累計収支　-1,800枚/);
});
