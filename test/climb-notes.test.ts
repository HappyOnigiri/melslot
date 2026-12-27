import assert from "node:assert/strict";
import test from "node:test";
import {
  climbGames,
  drawClimb,
  flyOn,
  openClimb,
} from "../src/engine/climb.ts";
import { commonBellShare, drawRole } from "../src/engine/draw-role.ts";
import { initial, start, stop } from "../src/engine/game.ts";
import { lotteryRole } from "../src/engine/rules.ts";
import { sum } from "../src/engine/sky.ts";
import { climbZone, createClimb, type ClimbView } from "../src/sky/climb.ts";
import { createGallery } from "../src/sky/art.ts";
import { createHud } from "../src/sky/hud.ts";
import { readTransfer, writeTransfer } from "../src/storage.ts";
import type { Quad, Sprite } from "../src/sky/gl.ts";
import { openBench } from "./stage-bench.ts";
import { dice, finishDriveJudge, playGame, snapshot } from "./support.ts";

await test("スキルの有無にかかわらず音符は8種ほぼ均等で、豪華になるほど100枚以上の割合が高い", () => {
  const rng = dice(123);
  for (const levels of [
    {},
    { updraft: 1, relaunch: 2 },
    { updraft: 1, relaunch: 3, moonLanding: 1, moonBlessing: 3 },
    { zeroEclipse: 1 },
    {
      zeroEclipse: 1,
      updraft: 1,
      relaunch: 3,
      moonLanding: 1,
      moonBlessing: 3,
    },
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
        const turn = (climb.turn = drawClimb(
          climb,
          left,
          role,
          rng,
          levels,
          0,
        ));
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

await test("旧版の途中セーブで表示したツインリングも第3停止で1回記録する", () => {
  const s = initial();
  playGame(s, "legend", 0.21);
  playGame(s, "miss", 0.21);
  finishDriveJudge(s);
  assert(start(s, "miss", () => 0.21));
  assert(stop(s, 0));
  delete s.legend!.climb!.turn!.pattern;
  const restored = readTransfer(writeTransfer(snapshot(s))).s;
  assert(stop(restored, 1));
  assert.equal(restored.legend!.climb!.patterns, undefined);
  assert(stop(restored, 2));
  assert.deepEqual(restored.legend!.climb!.patterns, {
    counts: [1, 0, 0, 0, 0, 0, 0, 0],
    last: 1,
  });
  assert.equal(restored.legend!.total, sum(s.legend!.climb!.turn!.gains));
});

// Inspect the actual quads, including the layer in front of the guitar.
// No timed screenshots or WebGL readback are needed to measure opacity.
function stage() {
  const { world, frame, hold } = openBench(climbZone.words);
  const hud = createHud(world, true);
  const scene = createClimb(world, hud);
  const atlas = world.painter.load(document.createElement("canvas"), 3808, 448);
  const sheet = (width: number) =>
    world.painter.load(document.createElement("canvas"), width, 2176);
  const wind = sheet(2752),
    beat = sheet(3440),
    jump = sheet(3440);
  const sheets = new Map([
    ["wind", wind],
    ["beat", beat],
    ["jump", jump],
    ["jewels", atlas],
  ]);
  world.art.get = (name) => {
    const texture = sheets.get(name);
    return texture && world.painter.whole(texture);
  };
  let gems: Quad[] = [];
  let rider: Sprite | undefined;
  world.painter.draw = (sprite: Sprite, quad: Quad) => {
    if (sprite.texture === atlas && !quad.fill) gems.push(quad);
    if (sprite.width === 684 && !quad.fill) rider = sprite;
  };
  function draw() {
    gems = [];
    rider = undefined;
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
  const view = (
    stops: number,
    pattern: number | undefined,
    gains = [50, 50, 50],
  ): ClimbView => ({
    stage: 3,
    stay: stops / 3,
    left: gains[0] ? 5 : 0,
    extra: !gains[0],
    heat: 0,
    over: stops === 3 && !gains[2],
    stops,
    total: sum(gains.slice(0, stops)),
    turn: {
      pattern,
      gains,
      heat: 0,
      ends: !gains[2],
      returns: false,
      rise: false,
      stock: 0,
    },
  });
  return {
    world,
    hud,
    scene,
    wait,
    draw,
    view,
    hold,
    rider: () => rider,
    beat,
    jump,
  };
}

await test("第2停止から復元しても溜めの音符は同じで、EXTRAでは当否を伏せる", () => {
  function charge(
    pattern: number | undefined,
    restored: boolean,
    extra = false,
  ) {
    const { scene, wait, hold, draw, view } = stage();
    const next = (n: number) =>
      view(n, pattern, extra ? [0, 0, pattern ? 100 : 0] : undefined);
    scene.rest(next(0));
    scene.lever(next(0), false);
    for (const n of [1, 2]) {
      scene.stop(next(n), n - 1);
      wait(65);
    }
    // Let the guitar settle to the same height before counting visible notes.
    wait(300);
    if (restored) scene.rest(next(2));
    hold(true);
    scene.stop(next(3), 2);
    wait(50);
    return draw().length;
  }
  assert(charge(8, false) > charge(1, false));
  for (let k = 1; k <= 8; k++) {
    assert.equal(charge(k, true), charge(k, false));
    assert.equal(charge(k, true, true), charge(undefined, false, true));
  }
});

await test("月面着陸の3Gは第3停止を離すまでLASTに表示しない", async (t) => {
  const original = document;
  t.after(() => Object.assign(globalThis, { document: original }));
  const digits: string[] = [];
  const context = original.createElement("canvas").getContext("2d")!;
  const pen = new Proxy(context, {
    get: (target, key) =>
      key === "fillText"
        ? (glyph: string) => {
            if (/^\d$/.test(glyph)) digits.push(glyph);
          }
        : Reflect.get(target, key),
  });
  Object.assign(globalThis, {
    document: {
      fonts: { load: () => Promise.resolve() },
      createElement: () => ({ getContext: () => pen }),
    },
  });
  const { world, scene, draw, wait, hold, view } = stage();
  Object.defineProperty(world.painter, "lost", { value: false });
  await Promise.resolve();
  digits.length = 0;
  const turn = { ...view(2, 6).turn!, rise: true };
  scene.rest({ ...view(2, 6), stage: 5, left: 1, turn });
  draw();
  assert.deepEqual(digits, ["1"]);
  hold(true);
  scene.stop({ ...view(3, 6), stage: 6, stay: 0, left: 4, turn }, 2);
  wait(24);
  draw();
  assert.deepEqual(digits, ["1"]);
  hold(false);
  wait(1);
  draw();
  assert.deepEqual(digits, ["1", "4"]);
});

await test("EXTRAの退場をレバーで合計まで送っても溜めの音符はフェードを続ける", () => {
  for (const released of [0, 6]) {
    const { world, scene, wait, hold, draw, view } = stage();
    const end = view(3, undefined, [0, 0, 0]);
    scene.rest(view(2, undefined, [0, 0, 0]));
    hold(true);
    scene.stop(end, 2);
    wait(50);
    const held = draw();
    assert(held.length > 0);
    hold(false);
    wait(released);
    const before = draw();
    world.clear();
    world.still();
    scene.rest(end, true);
    assert.deepEqual(draw(), before);
    wait(10);
    const half = draw();
    assert.equal(half.length, held.length);
    assert(half[0].alpha! < before[0].alpha!);
    wait(18);
    assert.equal(draw().length, 0);
  }
});

await test("第1停止の100枚を次の小さい数字が追い越さず、大きい第3停止でも順に合計に入る", () => {
  for (const third of [30, 100, 300]) {
    const { scene, wait, hud, view } = stage();
    const gains = [100, 50, third];
    const next = (n: number) => ({
      ...view(n, 8, gains),
      stage: 6,
      total: 500 + sum(gains.slice(0, n)),
    });
    hud.set(500);
    scene.rest(next(0));
    scene.lever(next(0), false);
    const credits = new Set<number>();
    for (const n of [1, 2, 3]) {
      scene.stop(next(n), n - 1);
      for (let i = 0; i < (n === 3 ? 150 : 6); i++) {
        wait(1);
        credits.add(hud.goal);
      }
    }
    assert.deepEqual([...credits], [500, 600, 650, 650 + third]);
  }
});

await test("着地中に次の第1停止を押しても空中から待機姿勢に飛ばない", () => {
  const { world, scene, draw, wait, view, rider, beat, jump } = stage();
  scene.rest(view(2, 8));
  scene.stop(view(3, 8), 2);
  for (let i = 0; i < 24; i++) {
    wait(1);
    draw();
  }
  assert.equal(rider()?.texture, jump);
  world.clear();
  scene.rest(view(0, 1), true);
  scene.lever(view(0, 1), false);
  wait(6);
  draw();
  const midair = rider()!;
  assert.equal(midair.texture, jump);
  scene.stop(view(1, 1), 0);
  wait(1);
  draw();
  assert.equal(rider()?.texture, jump);
  wait(20);
  draw();
  assert.equal(rider()?.texture, beat);
});

await test("失敗した画像だけ再取得し、風の絵が欠けても二人が残る", async (t) => {
  const { world, scene, draw, view, rider, beat, wait } = stage();
  const original = { Image, ImageBitmap: globalThis.ImageBitmap };
  t.after(() => {
    Object.assign(globalThis, original);
    Reflect.deleteProperty(globalThis, "createImageBitmap");
  });
  const counts = new Map<string, number>();
  function decode(src: string) {
    const n = (counts.get(src) ?? 0) + 1;
    counts.set(src, n);
    if (src.endsWith("-wind.webp") || (src.endsWith("-jewels.webp") && n === 1))
      throw Error("unavailable");
  }
  class Bitmap {
    width = 3440;
    height = 2176;
    close() {}
  }
  t.mock.method(globalThis, "fetch", async (url: string) => new Response(url));
  Object.assign(globalThis, {
    ImageBitmap: Bitmap,
    async createImageBitmap(file: Blob) {
      decode(await file.text());
      return new Bitmap();
    },
    Image: class {
      src = "";
      width = 3440;
      height = 2176;
      async decode() {
        decode(this.src);
      }
    },
  });
  const gallery = createGallery({ ...world.painter, lost: false });
  await gallery.ask(["wind", "beat", "jewels"]);
  assert.deepEqual([...counts.values()], [2, 1, 2]);
  assert(gallery.get("jewels"));
  assert.equal(gallery.get("wind"), undefined);
  const get = world.art.get;
  world.art.get = (name) => gallery.get(name) && get(name);
  scene.rest(view(0, 1));
  draw();
  assert.equal(rider()?.texture, beat);
  // The notes can appear before any of the three rider sheets arrive.
  world.art.get = (name) => (name === "jewels" ? get(name) : undefined);
  scene.stop(view(1, 1), 0);
  wait(18);
  assert(draw().length > 0);
  assert.equal(rider(), undefined);
});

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
