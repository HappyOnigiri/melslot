import assert from "node:assert/strict";
import test from "node:test";
import { wordless } from "../src/sky/faces.ts";
import { openGlass, sync } from "../src/sky/glass.ts";
import { drawing } from "../src/picture-quality.ts";
import "./stage-bench.ts";

await test("GPU待ちでも時計を進め、途中の発光だけを省いて最後の絵を送る", () => {
  const blank = document.createElement("canvas");
  const context = blank.getContext("webgl2")!;
  let ready = false;
  let passes = 0;
  let pending = 0;
  const gl = new Proxy(context, {
    get(target, name) {
      if (name === "fenceSync") return () => ({ id: ++pending });
      if (name === "deleteSync") return () => pending--;
      if (name === "drawArrays") return () => passes++;
      if (name === "getSyncParameter")
        return () => (ready ? target.SIGNALED : 0);
      if (name === "isContextLost") return () => false;
      return Reflect.get(target, name);
    },
  });
  const canvas = new Proxy(blank, {
    get(target, name) {
      if (name === "getContext")
        return (kind: string) => (kind === "webgl2" ? gl : context);
      return Reflect.get(target, name);
    },
  });
  Object.assign(globalThis, {
    document: { createElement: () => canvas },
    devicePixelRatio: 2,
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
  });
  for (const quality of ["high", "light"] as const) {
    drawing.quality = quality;
    ready = false;
    passes = 0;
    const glass = openGlass(blank, {
      words: wordless,
      beat: () => ({ phase: 0, ms: 400 }),
      lost() {},
    });
    assert(glass);
    const baseline = pending;
    let updates = 0;
    glass.world.at(0.03, () => updates++);
    for (let i = 1; i <= 5; i++) {
      sync(glass.world, i * 16);
      glass.begin(i === 5);
      glass.end();
      assert.equal(pending, baseline + 1);
      assert.equal(passes, i === 5 ? 20 : 10, "frame " + i);
    }
    assert.equal(updates, 1);
    assert.equal(glass.world.time, 0.08);
    ready = true;
    glass.begin();
    glass.end();
    assert.equal(passes, 30);
    glass.close();
  }
});
