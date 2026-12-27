import assert from "node:assert/strict";
import test from "node:test";
import { initial, start, stop, maxBet } from "../src/engine/game.ts";
import { buy } from "../src/skills/progress.ts";
import { exchange, unlockShop } from "../src/prizes/collection.ts";
import { restoreGameState } from "../src/save-state.ts";
import {
  greeting,
  isMilestone,
  queueMilestone,
} from "../src/share/milestones.ts";
import { bands } from "../src/share/lines.ts";
import { shareLine } from "../src/share/voice.ts";
import { liveResultShare, settleShare, score } from "../src/share/score.ts";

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
  const result = score(s);
  assert.equal(
    result.text,
    [
      "スロットめるちゃもで遊んだよ！",
      "",
      "💰 累計収支　+780枚",
      "🎰 総回転数　701G",
      "⚡ 取得スキル　2/44種類",
      "🎁 獲得景品　1/36点",
      "🏆 実績解除　2/127件",
      "",
      result.name + "「" + result.line.text + "」",
      "",
      "#スロットめるちゃも",
    ].join("\n"),
  );
  assert(!score(s).moon);
  s.totalOut = 0;
  assert.match(score(s).text, /累計収支　-1,800枚/);
});

await test("収支11区間の境界と160本。区間ごとに一巡し、周回直後も重複しない", () => {
  const s = initial();
  const edges = [
    1000000,
    100000,
    10000,
    1000,
    1,
    0,
    -999,
    -9999,
    -99999,
    -999999,
    -Infinity,
  ];
  assert.deepEqual(
    bands.map((b) => b.min),
    edges,
  );
  const all = new Set<string>();
  for (const [i, { lines }] of bands.entries()) {
    const count = [2, 3, 4, 6, 7].includes(i) ? 20 : 10;
    assert.equal(lines.length, count);
    assert.equal(lines.filter((l) => l.player === "M").length, count / 2);
    const net = Math.max(-9999999999, edges[i]);
    let current = shareLine(s, net);
    assert(lines.includes(current));
    assert.equal(shareLine(s, i ? edges[i - 1] - 1 : 9999999999), current);
    const seen = new Set([current.text]);
    for (let j = 1; j < count; j++) {
      current = shareLine(s, net, true);
      seen.add(current.text);
    }
    assert.equal(seen.size, count);
    for (const t of seen) all.add(t);
    assert.notEqual(shareLine(s, net, true), current);
  }
  assert.equal(all.size, 160);
});

await test("個別ボーナスのTOTALと最終停止では維持し、ライブのTOTALでだけ一度更新", () => {
  const s = initial();
  function spin(role: "at" | "bell" | "miss") {
    assert(start(s, role, () => 0.99));
    for (const r of s.spin!.nav ?? [0, 1, 2]) assert(stop(s, r));
    settleShare(s);
  }
  spin("at");
  for (let i = 0; i < 8; i++) spin("bell");
  assert(s.bonusResult);
  const first = score(s).line;
  assert(maxBet(s, liveResultShare));
  assert.equal(score(s).line, first);
  for (let i = 0; i < 20; i++) spin("miss");
  assert.equal(s.mode, "normal");
  assert.equal(score(s).line, first);
  const skipped = restoreGameState(s);
  assert(start(skipped, "miss", () => 0.99));
  assert.equal(score(skipped).line, first);
  assert(maxBet(s, liveResultShare));
  const next = score(s).line;
  assert.notEqual(next, first);
  assert(!maxBet(s, liveResultShare));
  assert.equal(score(s).line, next);
  const restored = restoreGameState(s);
  assert.equal(score(restored).line, next);
  assert.deepEqual(restored.shareVoice, s.shareVoice);
});

await test("開かずに別の収支表を経て戻った場合も更新し、壊れた履歴は捨てる", () => {
  const s = initial();
  s.totalOut = 999;
  const line = score(s).line;
  s.totalOut = 1000;
  settleShare(s);
  s.totalOut = 999;
  settleShare(s);
  assert.notEqual(score(s).line, line);
  const voice = s.shareVoice!;
  voice.used[voice.band] = [99];
  assert.equal(restoreGameState(s).shareVoice, undefined);
});
