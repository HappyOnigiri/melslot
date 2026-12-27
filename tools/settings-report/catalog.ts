import { readdirSync } from "node:fs";
import { prizes } from "../../src/prizes/catalog.ts";
import { shelfSize, unlockMedals } from "../../src/prizes/collection.ts";
import { byId, skills } from "../../src/skills/catalog.ts";
import { unlockGames } from "../../src/skills/progress.ts";
import { floors, limit, settings } from "../../src/casino/rules.ts";
import { minimum } from "../../src/casino/floors.ts";
import { adventures } from "../../src/album/adventures.ts";
import { conversations } from "../../src/album/conversations.ts";
import { fmt, type Table } from "./tables.ts";

export const shop: Table[] = [
  {
    products: true,
    title: `景品交換所・全${prizes.length}点`,
    source: "src/prizes/catalog.ts · collection.ts",
    note: `所持 ${fmt(unlockMedals)}枚で開放。入荷順に未交換の先頭 ${shelfSize}点を陳列。画像で拡大。全品で ${fmt(prizes.reduce((sum, p) => sum + p.cost, 0))}枚。`,
    columns: ["商品名", "交換枚数", "入荷順", "種類", "説明", "ID"],
    rows: prizes.map((p, i) => [
      p.name,
      fmt(p.cost),
      i + 1,
      {
        panel: "パネル",
        badge: "缶バッジ",
        plush: "ぬいぐるみ",
        ticket: "チケット",
        book: "冊子",
      }[p.kind],
      p.desc,
      p.id,
    ]),
  },
  {
    title: "地下カジノ",
    source: "src/casino/rules.ts · floors.ts",
    note: `各フロアの設定は ${settings.join("・")}。上限は合計 ${fmt(limit)}G。`,
    columns: ["フロア", "倍率", "入場に必要な枚数"],
    rows: floors.map((f, i) => [f.name, "×" + f.rate, fmt(minimum(i))]),
  },
];

export const progression: Table[] = [
  ...(["base", "role", "live"] as const).map((branch) => ({
    title: "スキル・" + { base: "基本", role: "小役", live: "ライブ" }[branch],
    source: "src/skills/" + branch + ".ts",
    note: `スキル開放は ${fmt(unlockGames)}G。費用は各レベルの購入枚数。チャージは短縮前。`,
    columns: [
      "スキル",
      "Lv",
      "費用",
      "効果",
      "前提スキル",
      "解放条件",
      "チャージ / 持続",
      "ID",
    ],
    rows: skills
      .filter((s) => s.branch === branch)
      .flatMap((s) =>
        s.levels.map((lv, i) => [
          s.name,
          i + 1,
          fmt(lv.cost),
          [s.about, lv.note, lv.mark, s.settings?.join("・")]
            .filter(Boolean)
            .join("\n"),
          Object.entries(s.needs)
            .map(([key, v]) => byId[key].name + " Lv" + v)
            .join("\n") || "—",
          s.cond?.text.replace("{n}", fmt(lv.n)) ?? "—",
          [s.charge, s.duration].map((v) => (v ? v + "G" : "—")).join(" / "),
          s.id,
        ]),
      ),
  })),
  {
    title: "アルバム",
    note: "写真ごとの達成条件。",
    source: "src/album/adventures.ts · conversations.ts",
    columns: ["タイトル", "ID", "条件"],
    rows: [...adventures, ...conversations]
      .sort((a, b) => a[0] - b[0])
      .map(([id, title, goal]) => [title, id, goal]),
  },
];

function serialize(value: unknown) {
  return JSON.stringify(value, (_key, v: unknown) =>
    typeof v === "number" && !Number.isFinite(v) ? String(v) : v,
  );
}
export async function definitions(): Promise<Table[]> {
  const dir = new URL("../../src/engine/parameters/", import.meta.url);
  const tables: Table[] = [];
  for (const file of readdirSync(dir).sort()) {
    if (!file.endsWith(".ts")) continue;
    const values: Record<string, unknown> = await import(
      new URL(file, dir).href
    );
    tables.push({
      title: file,
      source: "src/engine/parameters/" + file,
      note: "エクスポートされた定数。配列とオブジェクトは定義順、確率は小数のまま表示。",
      columns: ["定数名", "値"],
      rows: Object.entries(values)
        .filter(([, v]) => typeof v !== "function")
        .map(([k, v]) => [k, serialize(v)]),
    });
  }
  return [
    ...tables,
    ...(
      [
        ["景品", prizes],
        ["スキル", skills],
      ] as const
    ).map(([title, items]) => ({
      title: title + "の全項目",
      source:
        title === "景品" ? "src/prizes/catalog.ts" : "src/skills/catalog.ts",
      note: "表示用の属性を含むカタログの元データ。",
      columns: ["ID", "値"],
      rows: items.map((item) => [item.id, serialize(item)]),
    })),
  ];
}
