import assert from "node:assert/strict";
import { test } from "node:test";

// Set the build flag before loading the engine and the production save reader.
Object.defineProperty(globalThis, "SLOT_LOCAL_DEBUG", { value: false });
const { initial } = await import("../src/engine/game.ts");
const { loadFirstSeat } = await import("../src/initial-seat.ts");
const { key, fallback, persist, tabSave } = await import("../src/storage.ts");

await test("本番の初回読込は記録なしと読込失敗で台を抽選し、復元できた設定6を保つ", (t) => {
  t.mock.method(Math, "random", () => 0.25);
  const records = new Map<string, string>();
  const store = {
    getItem: (name: string) => records.get(name) ?? null,
    setItem: (name: string, value: string) => records.set(name, value),
  };
  const saves = tabSave(() => store);
  const fresh = initial();
  assert.equal(fresh.setting, 6);
  assert.equal(loadFirstSeat(fresh, saves), null);
  assert.equal(fresh.setting, 2);
  assert.ok(fresh.skills);
  assert.equal(fresh.scenery?.place, fresh.daily.place);

  persist(store, { s: initial(), sound: true, levels: {} });
  assert.equal(loadFirstSeat(initial(), saves)?.s.setting, 6);
  records.set(key, "{");
  const recovered = loadFirstSeat(initial(), saves);
  assert.ok(recovered?.recovered);
  assert.equal(recovered.s.setting, 6);

  records.set(fallback, "{");
  const blocked = tabSave(() => {
    throw Error("storage unavailable");
  });
  for (const failedRead of [saves, blocked]) {
    const s = initial();
    assert.throws(() => loadFirstSeat(s, failedRead));
    assert.equal(s.setting, fresh.setting);
    assert.deepEqual(s.skills, fresh.skills);
    assert.equal(s.scenery?.place, s.daily.place);
    assert.equal(records.get(key), "{");
    assert.equal(records.get(fallback), "{");
  }
});
