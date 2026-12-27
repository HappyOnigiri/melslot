import assert from "node:assert/strict";
import test from "node:test";
import { deflateSync } from "node:zlib";
import { inflate, unpacked } from "../src/inflate.ts";
import { fetchAhead, takePackage } from "../src/sound-files.ts";

await test("圧縮曲はBlobで渡し、Workerの失敗後や非対応時にも同じ入力から復旧する", async (t) => {
  const source = new TextEncoder().encode("abc".repeat(1000));
  const bytes = Uint8Array.from(deflateSync(source));
  const fetches = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(bytes),
  );
  const packed = await takePackage("song");
  await fetchAhead("preloaded");
  const cached = await takePackage("preloaded");
  assert.equal(fetches.mock.callCount(), 2);
  const sent: number[] = [];
  class Decoder {
    onmessage!: (event: { data: ArrayBuffer | undefined }) => void;
    onerror!: (event: { preventDefault(): void }) => void;
    async postMessage(question: [Blob]) {
      const [file] = structuredClone(question);
      assert(file instanceof Blob);
      sent.push(file.size);
      if (sent.length === 2) return this.onmessage({ data: undefined });
      if (sent.length === 3) return this.onerror({ preventDefault() {} });
      const stream = file
        .stream()
        .pipeThrough(new DecompressionStream("deflate"));
      this.onmessage({ data: await new Response(stream).arrayBuffer() });
    }
  }
  Object.assign(globalThis, { document: {}, Worker: Decoder });
  t.after(() => {
    Reflect.deleteProperty(globalThis, "document");
    Reflect.deleteProperty(globalThis, "Worker");
  });
  for (const file of [packed, cached, packed]) {
    assert.deepEqual(new Uint8Array(await inflate(file)), source);
    assert.deepEqual(new Uint8Array(await file.arrayBuffer()), bytes);
  }
  await unpacked();
  Reflect.deleteProperty(globalThis, "Worker");
  assert.deepEqual(new Uint8Array(await inflate(packed)), source);
  assert.deepEqual(sent, [bytes.length, bytes.length, bytes.length]);
});
