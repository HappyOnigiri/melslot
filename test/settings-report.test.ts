import assert from "node:assert/strict";
import test from "node:test";
import { prizes } from "../src/prizes/catalog.ts";
import { skills } from "../src/skills/catalog.ts";
import { settings } from "../src/engine/settings.ts";
import {
  normalRates,
  stageLengths,
  durationLimits,
} from "../src/engine/parameters/normal.ts";
import {
  shop,
  progression,
  definitions,
} from "../tools/settings-report/catalog.ts";
import { basic, ordinary, live } from "../tools/settings-report/lottery.ts";
import { bonus } from "../tools/settings-report/bonus.ts";
import { estimates, fmt } from "../tools/settings-report/tables.ts";
import { sample } from "../tools/settings-report/sample.ts";

await test("景品の入荷順と価格、全スキルの各レベルをカタログから取得する", () => {
  assert.deepEqual(
    shop[0].rows.map((r) => [r[0], r[1]]),
    prizes.map((p) => [p.name, fmt(p.cost)]),
  );
  assert.deepEqual(
    progression
      .slice(0, -1)
      .flatMap((t) => t.rows.map((r) => [r[0], r[1], r[2]])),
    skills.flatMap((s) => s.levels.map((l, i) => [s.name, i + 1, fmt(l.cost)])),
  );
});
await test("全設定の比較表と公開定数を欠落なく表示し、未観測を0%にしない", async () => {
  const raw = await definitions();
  assert.equal(
    raw
      .find((t) => t.title === "normal.ts")
      ?.rows.find((r) => r[0] === "normalRates")?.[1],
    JSON.stringify(normalRates),
  );
  const trial = estimates(1);
  assert.equal(trial[2].rows[0][1], "—\n0 / 0");
  for (const t of [
    ...trial,
    ...basic,
    ...ordinary,
    ...live,
    ...bonus,
    ...shop,
    ...progression,
    ...raw,
  ]) {
    if (t.columns[0] === "項目")
      assert.deepEqual(
        t.columns.slice(1),
        settings.map((s) => "設定" + s),
      );
    for (const r of t.rows) {
      assert.equal(r.length, t.columns.length, t.title);
      for (const v of r) {
        assert.ok(v != null, t.title);
        assert.doesNotMatch(String(v), /NaN|undefined/, t.title);
      }
    }
  }
});
await test("高確の長さと振り分けの境界は対応し、各設定の集計が成立する", () => {
  assert.equal(stageLengths.length, durationLimits.length);
  assert.equal(durationLimits.at(-1), 1);
  assert.throws(() => sample(1, -1));
  for (const setting of settings) {
    const m = sample(setting, 1000);
    assert.equal(m.games, 1000);
    assert.ok(m.normal > 0 && m.normal <= m.games);
    assert.ok(m.high <= m.cz);
    assert.equal(m.hits, m.red + m.double + m.blue + m.legend + m.judging);
  }
});
