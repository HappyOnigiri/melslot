import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import test from "node:test";
import { choices, prepareParody } from "../src/debug/parody.ts";
import { initial, start } from "../src/engine/game.ts";
import { filmPictures } from "../src/parody/film-pictures.ts";
import { fetchAhead } from "../src/sound-files.ts";
import { picturesByTurn } from "../src/parody/pictures.ts";
import { lengths } from "../src/engine/parody-lengths.ts";
import {
  climbFiles,
  curtainFiles,
  premiereFiles,
  shrineFiles,
  upcoming,
} from "../src/scene-files.ts";
import { prepareStage } from "../src/debug/stages.ts";
import { publishable } from "../tools/public-files.ts";

await test("二人の動きと音符の絵はDUAL DRIVEの告知中から先読みし、払い出しでは外す", () => {
  const s = initial();
  assert(!upcoming(s).includes(climbFiles));
  const ready = prepareStage(s, "climb", () => 0.98)!;
  assert.equal(upcoming(ready)[0], climbFiles);
  assert.equal(upcoming(ready)[0].bitmap, true);
  for (const file of Object.values(climbFiles.pictures))
    assert(existsSync("public/" + file), file);
  const paying = prepareStage(s, "pay", () => 0.98)!;
  assert(!upcoming(paying).includes(climbFiles));
});

await test("全試写で抽選前の先読み候補と開始時の演出が一致し、未登録・欠落の画像がない", () => {
  const pictures = new Set<string>();
  const ids = new Set<string>();
  for (const key of Object.keys(choices)) {
    const { state } = prepareParody(initial(), key)!;
    const before = structuredClone(state);
    const [files] = upcoming(state);
    assert.deepEqual(state, before);
    assert(start(state, "middleCherry", () => 0.98));
    assert(state.parody);
    const id = state.parody.id;
    ids.add(id);
    const turns = picturesByTurn[id];
    assert.equal(turns.length, lengths[id]);
    assert.deepEqual(
      new Set(turns.flatMap((row) => row.split(" "))),
      new Set(Object.keys(files.pictures)),
      id,
    );
    assert.equal(files.bitmap, true);
    assert.equal(files.audio, "audio/" + id + ".parody");
    for (const path of Object.values(files.pictures)) pictures.add(path);
    for (const name of files.fonts ?? [])
      assert(existsSync("public/fonts/" + name + ".woff2"), name);
    assert.deepEqual(upcoming(state), []);
  }
  assert.deepEqual(ids, new Set(Object.keys(lengths)));
  const disk = readdirSync("public/parody", {
    recursive: true,
    encoding: "utf8",
  })
    .filter(
      (path) => publishable(path) && /\.(png|webp|jpe?g|avif|svg)$/i.test(path),
    )
    .map((path) => "parody/" + path);
  assert.deepEqual(pictures, new Set(disk));
});

await test("神社は初当たり前の90Gから優先し、当選後は候補から外す", () => {
  const s = initial();
  s.games = s.since = 89;
  assert(!upcoming(s).includes(shrineFiles));
  s.games = s.since = 90;
  assert.equal(upcoming(s)[0], shrineFiles);
  for (const file of Object.values(shrineFiles.pictures))
    assert(existsSync("public/" + file), file);
  s.hits = 1;
  assert(!upcoming(s).includes(shrineFiles));
});

await test("STでは設定によらず告知5枚と終演3枚を先読みする", () => {
  const s = initial();
  assert(!upcoming(s).includes(curtainFiles));
  assert(!upcoming(s).includes(premiereFiles));
  for (const setting of [0, 1, 2, 3, 4, 5, 6, 7] as const) {
    s.mode = "rush";
    s.setting = setting;
    assert(upcoming(s).includes(curtainFiles));
    assert(upcoming(s).includes(premiereFiles));
  }
  assert.equal(Object.keys(premiereFiles.pictures).length, 5);
  assert.equal(Object.keys(curtainFiles.pictures).length, 3);
  for (const files of [premiereFiles, curtainFiles])
    for (const path of Object.values(files.pictures))
      assert(existsSync("public/" + path), path);
});

await test("パロディは先読みを引き継ぎ、再生中の絵も終了後に届いた絵も解放する", async (t) => {
  const downloaded: string[] = [];
  const decoded: string[] = [];
  const closed: string[] = [];
  t.mock.method(globalThis, "fetch", (url: string) => {
    downloaded.push(url);
    return Promise.resolve(new Response(url));
  });
  function gate() {
    let resolve!: () => void;
    const promise = new Promise<void>((done) => {
      resolve = done;
    });
    return { promise, resolve };
  }
  const last = gate();
  const entered = gate();
  const released = gate();
  const original = Object.getOwnPropertyDescriptor(
    globalThis,
    "createImageBitmap",
  );
  t.after(() => {
    if (original)
      Object.defineProperty(globalThis, "createImageBitmap", original);
    else Reflect.deleteProperty(globalThis, "createImageBitmap");
  });
  Object.defineProperty(globalThis, "createImageBitmap", {
    configurable: true,
    value: async (file: Blob) => {
      const key = await file.text();
      decoded.push(key);
      if (key === "./c") {
        entered.resolve();
        await last.promise;
      }
      return {
        close() {
          closed.push(key);
          if (key === "./c") released.resolve();
        },
      };
    },
  });
  await fetchAhead("./a", "low");
  const turns = [["a"], ["a", "b"], ["c"]];
  const film = filmPictures({ a: "a", b: "b", c: "c" }, turns, 1);
  await film.ready(1);
  assert.deepEqual(decoded, ["./a"]);
  film.warmNext(1);
  await film.ready(2);
  assert.deepEqual(decoded, ["./a", "./b"]);
  assert.deepEqual(downloaded, ["./a", "./b", "./c"]);
  assert.deepEqual(closed, []);
  film.warmNext(2);
  await entered.promise;
  film.close();
  last.resolve();
  await released.promise;
  assert.deepEqual(closed, ["./a", "./b", "./c"]);
  assert.deepEqual(film.images, {});
});
