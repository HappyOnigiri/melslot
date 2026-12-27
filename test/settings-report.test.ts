import { photos } from "../src/album/catalog.ts";
import { readFileSync, readdirSync } from "node:fs";
import { product, illustration } from "../src/prizes/art.ts";
import { artwork } from "../tools/settings-report/art.ts";
import { initial } from "../src/engine/game.ts";
import { sessionGames } from "../src/engine/session-cz.ts";
import { drawSection } from "../src/engine/session-run.ts";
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
  skillTables,
  achievements,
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
    skillTables.flatMap((t) => t.rows.map((r) => [r[0], r[1], r[2]])),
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
    ...skillTables,
    ...achievements,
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

await test("設定ファイルの全公開値とカタログの全項目を一覧に含める", async () => {
  const raw = await definitions();
  const path = new URL("../src/engine/parameters/", import.meta.url);
  for (const file of readdirSync(path).filter((f) => f.endsWith(".ts"))) {
    const values: Record<string, unknown> = await import(
      new URL(file, path).href
    );
    const rows = raw.find((t) => t.title === file)?.rows;
    assert.ok(rows, file);
    assert.deepEqual(
      rows.map((r) => r[0]),
      Object.keys(values),
      file,
    );
    for (const [name, value] of rows) {
      const expected = JSON.stringify(values[name], (_k, v: unknown) =>
        v === Infinity ? "Infinity" : v,
      );
      assert.equal(value, expected, file + " " + name);
    }
  }
  for (const [title, items] of [
    ["景品", prizes],
    ["スキル", skills],
  ] as const) {
    const table = raw.find((t) => t.title === title + "の全項目");
    for (const item of items)
      assert.equal(
        table?.rows.find((r) => r[0] === item.id)?.[1],
        JSON.stringify(item),
        item.id,
      );
  }
});

await test("全商品の正面とぬいぐるみの各方向がゲームの画像とバイト単位で一致する", () => {
  const art = artwork();
  assert.deepEqual(Object.keys(art).sort(), prizes.map((p) => p.id).sort());
  for (const item of prizes) {
    const pictures = art[item.id];
    const views =
      item.kind === "plush"
        ? [
            product(item),
            illustration(item, "side"),
            illustration(item, "back"),
          ]
        : [product(item)];
    assert.equal(pictures.tint, item.tint);
    assert.equal(pictures.views.length, views.length);
    views.forEach((markup, i) => {
      const source = markup.match(/src="\.\/([^"]+)"/)?.[1];
      const bytes = pictures.views[i].match(/base64,([^"]+)"/)?.[1];
      assert.ok(source && bytes, item.id);
      assert.ok(
        readFileSync(new URL("../public/" + source, import.meta.url)).equals(
          Buffer.from(bytes, "base64"),
        ),
        item.id,
      );
    });
  }
});

await test("設定ごとのCZの表示確率で実際のパート抽選の当落が切り替わる", () => {
  const rows = live.find((t) => t.title === "CZ のパート突破率")?.rows;
  assert.ok(rows);
  for (const [i, setting] of settings.entries()) {
    for (const [index, kind] of (["cz", "high", "extra"] as const).entries()) {
      const rate: number =
        Number(String(rows[index][i + 1]).replace("%", "")) / 100;
      assert.ok(rate >= 0 && rate <= 1);
      const rolls: number[] = [rate - 1e-8, rate + 1e-8];
      for (const roll of rolls) {
        if (roll < 0 || roll >= 1) continue;
        const s = initial();
        s.mode = kind === "extra" ? "extra" : "cz";
        s.high = kind === "high";
        s.setting = setting;
        s.left = sessionGames[kind];
        drawSection(s, "miss", () => roll);
        assert.equal(
          s.run?.clear,
          roll < rate,
          "設定" + setting + " / " + kind,
        );
      }
    }
  }
});

await test("実績ページはアルバムの全件をID順に表示する", () => {
  assert.deepEqual(
    achievements.flatMap((t) => t.rows),
    [...photos.keys()]
      .sort((a, b) => a - b)
      .map((id) => {
        const item = photos.get(id);
        assert.ok(item);
        return [item.title, id, item.goal];
      }),
  );
});
