import assert from "node:assert/strict";
import test from "node:test";
import { deflateSync } from "node:zlib";
import { loadSounds, soundsLoaded } from "../src/sound-queue.ts";
import { musicBuffer, score } from "../src/zone-music.ts";
import { padding, partNames, parts, scoreRate } from "../src/zone-score.ts";
import { arrived, takeFile } from "../src/sound-files.ts";
import { openMeter } from "../src/sound-meter.ts";

const park = { mode: "park", music: true, effects: false } as const;
const muted = { ...park, music: false };

// Only the index is needed to exercise the download and unpacking path.
function pack() {
  const index = new DataView(new ArrayBuffer(4 + 13 * partNames.length));
  index.setUint32(0, 0x4d535331);
  partNames.forEach((part, i) => {
    const { beats, bpm, gain } = parts[part];
    const at = 4 + i * 13;
    index.setUint32(at, Math.round((60 * beats * scoreRate) / bpm));
    index.setUint32(at + 4, 1);
    index.setUint16(at + 8, beats);
    index.setUint16(at + 10, Math.round(1000 * gain));
  });
  return new Uint8Array(deflateSync(new Uint8Array(index.buffer)));
}

await test("共通曲は失敗時だけ15秒後に再取得し、曲ごとの失敗も破棄する", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: new EventTarget(),
  });
  t.after(() => Reflect.deleteProperty(globalThis, "window"));
  const { beats, bpm } = parts.park;
  const frames = Math.round((60 * beats * scoreRate) / bpm);
  const channel = new Float32Array(frames);
  Object.defineProperty(globalThis, "OfflineAudioContext", {
    configurable: true,
    value: class {
      async decodeAudioData() {
        return {
          numberOfChannels: 2,
          sampleRate: scoreRate,
          length: frames + padding * scoreRate,
          copyFromChannel() {},
        };
      }
      createBuffer() {
        return {
          numberOfChannels: 2,
          length: frames,
          getChannelData: () => channel,
        };
      }
    },
  });
  t.after(() => Reflect.deleteProperty(globalThis, "OfflineAudioContext"));
  let requests = 0;
  t.mock.method(globalThis, "fetch", async () => {
    if (++requests <= 2) throw Error("offline");
    return new Response(pack());
  });
  const context = new OfflineAudioContext(2, 1, scoreRate);
  const part = () => musicBuffer(context, "park");
  for (const count of [1, 2]) {
    loadSounds(park);
    await soundsLoaded();
    const failed = part();
    await assert.rejects(failed, /offline/);
    loadSounds(park);
    assert.equal(part(), failed);
    t.mock.timers.tick(14999);
    assert.equal(requests, count);
    t.mock.timers.tick(1);
    assert.equal(requests, count + 1);
    assert.notEqual(part(), failed);
    if (count === 1) await assert.rejects(part(), /offline/);
    else assert.equal((await part()).length, frames);
  }
  await soundsLoaded();
  const bank = await score();
  assert(bank.has("park"));
  window.dispatchEvent(new Event("online"));
  assert.equal(await score(), bank);
  assert.equal(requests, 3);
});

await test("音量を両方0にすると進捗を隠し、片方を戻すと再表示して完了時に消す", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let now = 0;
  t.mock.method(performance, "now", () => now);
  const tick = (ms: number) => {
    now += ms;
    t.mock.timers.tick(ms);
  };
  let visible = "";
  class Element {
    style = { setProperty() {} };
    setAttribute() {}
    set textContent(value: string) {
      visible = value;
    }
    remove() {
      visible = "";
    }
    append() {}
  }
  for (const [key, value] of Object.entries({
    HTMLElement: Element,
    document: {
      querySelector: () => new Element(),
      createElement: () => new Element(),
    },
  })) {
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => Reflect.deleteProperty(globalThis, key));
  }
  let release!: (response: Response) => void;
  t.mock.method(
    globalThis,
    "fetch",
    () =>
      new Promise<Response>((resolve) => {
        release = resolve;
      }),
  );
  const plan = { mode: "park", music: false, effects: true } as const;
  loadSounds(plan);
  tick(500);
  loadSounds(muted);
  tick(500);
  assert.equal(visible, "");
  loadSounds(plan);
  tick(250);
  assert.equal(visible, "音をロード中 0%");
  loadSounds(muted);
  tick(250);
  assert.equal(visible, "");
  loadSounds(plan);
  tick(250);
  assert.equal(visible, "音をロード中 0%");
  release(new Response(new Uint8Array(1)));
  await soundsLoaded();
  assert.equal(visible, "");
  let part = NaN;
  const close = openMeter(() => part);
  tick(1000);
  assert.equal(visible, "");
  part = Infinity;
  tick(250);
  assert.equal(visible, "");
  part = 0.5;
  tick(250);
  assert.equal(visible, "音をロード中 50%");
  close();
});

await test("Content-Length がない音源も概算量で進め、完了前に100%にしない", async (t) => {
  const stream = new TransformStream<Uint8Array, Uint8Array>();
  const writer = stream.writable.getWriter();
  t.mock.method(globalThis, "fetch", async () => new Response(stream.readable));
  const url = "test.score";
  const job = takeFile(url);
  await writer.write(new Uint8Array(50));
  await new Promise<void>((done) => setImmediate(done));
  assert.equal(arrived(url, 100), 0.5);
  await writer.write(new Uint8Array(60));
  await new Promise<void>((done) => setImmediate(done));
  assert.equal(arrived(url, 100), 0.99);
  await writer.close();
  assert.equal((await job).byteLength, 110);
});
