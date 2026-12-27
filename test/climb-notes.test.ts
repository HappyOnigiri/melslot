import assert from "node:assert/strict";
import test from "node:test";
import {
  climbGames,
  drawClimb,
  flyOn,
  openClimb,
} from "../src/engine/climb.ts";
import { commonBellShare, drawRole } from "../src/engine/draw-role.ts";
import { lotteryRole } from "../src/engine/rules.ts";
import { sum } from "../src/engine/sky.ts";
import { climbZone, createClimb, type ClimbView } from "../src/sky/climb.ts";
import { createHud } from "../src/sky/hud.ts";
import type { Quad, Sprite } from "../src/sky/gl.ts";
import { openBench } from "./stage-bench.ts";
import { dice } from "./support.ts";

await test("スキルの有無にかかわらず音符は8種ほぼ均等で、豪華になるほど100枚以上の割合が高い", () => {
  const rng = dice(123);
  for (const levels of [
    {},
    { updraft: 1, relaunch: 2 },
    { updraft: 1, relaunch: 3, moonLanding: 1, moonBlessing: 3 },
  ]) {
    const counts = Array<number>(8).fill(0),
      high = counts.slice();
    let repeats = 0;
    for (let i = 0; i < 10000; i++) {
      const climb = openClimb();
      let left = climbGames;
      for (;;) {
        const role = lotteryRole({
          role: drawRole(rng()),
          common: rng() < commonBellShare(1),
        });
        const turn = (climb.turn = drawClimb(climb, left, role, rng, levels));
        const { pattern } = turn;
        if (turn.ends) assert.equal(pattern, undefined);
        else {
          assert(pattern && pattern >= 1 && pattern <= 8);
          repeats += Number(pattern === climb.patterns?.last);
          counts[pattern - 1]++;
          if (sum(turn.gains) >= 100) high[pattern - 1]++;
        }
        left = flyOn(climb, left, levels);
        if (turn.ends && !turn.returns) break;
      }
    }
    const paid = sum(counts);
    assert(repeats / paid < 0.03);
    for (const [i, count] of counts.entries()) {
      assert(Math.abs(count / paid - 0.125) < 0.004);
      if (i) assert(high[i] / count > high[i - 1] / counts[i - 1]);
    }
  }
});

await test("同じ予告色の中で音符を選び、次の乱数を消費しない", () => {
  const roll = (hint: number) => {
    const draws = [0.1, 0.1, 0.1, hint];
    const turn = drawClimb(openClimb(), climbGames, "miss", () => {
      assert(draws.length);
      return draws.shift()!;
    });
    assert.equal(draws.length, 0);
    return turn;
  };
  const { pattern: first, ...a } = roll(0.5000001);
  const { pattern: last, ...b } = roll(0.5009999);
  assert.deepEqual(a, b);
  assert.equal(first, 1);
  assert.equal(last, 8);
});

// Inspect the actual quads, including the layer in front of the guitar.
// No timed screenshots or WebGL readback are needed to measure opacity.
function stage() {
  const { world, frame } = openBench(climbZone.words);
  const hud = createHud(world, true);
  const scene = createClimb(world, hud);
  const atlas = world.painter.load(document.createElement("canvas"), 3808, 448);
  const sheet = world.painter.load(
    document.createElement("canvas"),
    3440,
    2176,
  );
  world.art.get = (name) =>
    world.painter.whole(name === "jewels" ? atlas : sheet);
  let gems: Quad[] = [];
  world.painter.draw = (sprite: Sprite, quad: Quad) => {
    if (sprite.texture === atlas && !quad.fill) gems.push(quad);
  };
  function draw() {
    gems = [];
    scene.draw();
    return gems;
  }
  function wait(frames: number) {
    for (let i = 0; i < frames; i++)
      frame(
        (dt) => {
          scene.step(dt);
          hud.step(dt);
        },
        () => {},
      );
  }
  const view = (stops: number, pattern: number): ClimbView => ({
    stage: 3,
    stay: stops / 3,
    left: 5,
    extra: false,
    heat: 0,
    over: false,
    stops,
    total: stops * 50,
    turn: {
      pattern,
      gains: [50, 50, 50],
      heat: 0,
      ends: false,
      returns: false,
      rise: false,
      stock: 0,
    },
  });
  return { world, hud, scene, wait, draw, view };
}

await test("8種とも次のレバーを受け付けてから0.46秒かけて音符が消える", () => {
  for (let k = 1; k <= 8; k++) {
    const { world, hud, scene, wait, draw, view } = stage();
    const next = view(0, k);
    scene.rest(next);
    scene.lever(next, true);
    for (const n of [1, 2, 3]) {
      scene.stop(view(n, k), n - 1);
      wait(26);
    }
    const before = draw();
    assert(before.length > 2);
    assert(world.busy);
    world.clear();
    world.still();
    hud.set(150);
    const fresh = { ...next, total: 150 };
    scene.rest(fresh, true);
    scene.lever(fresh, false);
    assert.deepEqual(draw(), before);
    wait(14);
    const half = draw();
    assert.equal(half.length, before.length);
    for (const [i, q] of half.entries()) {
      assert(q.y < before[i].y);
      assert(Math.abs(q.alpha! / before[i].alpha! - 0.5) < 0.02);
    }
    wait(14);
    assert.equal(draw().length, 0);
  }
});

await test("復元で過ぎた停止の音符は再生せず、次の停止から再開する。動きを抑える設定では出さない", () => {
  const { world, scene, draw, view, wait } = stage();
  scene.rest(view(1, 8));
  wait(8);
  assert.equal(draw().length, 0);
  scene.stop(view(2, 8), 1);
  wait(18);
  assert(draw().length > 0);
  world.calm = true;
  scene.rest(view(2, 8));
  scene.stop(view(3, 8), 2);
  wait(26);
  assert.equal(draw().length, 0);
});
