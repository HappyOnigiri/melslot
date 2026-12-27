import { wager } from "../../src/engine/medals.ts";
import { settings, type Setting } from "../../src/engine/settings.ts";
import { sample, seed } from "./sample.ts";

export type Cell = string | number;
export interface Table {
  title: string;
  products?: boolean;
  note: string;
  source: string;
  columns: string[];
  rows: Cell[][];
}
export function matrix(
  title: string,
  note: string,
  source: string,
  rows: Cell[][],
): Table {
  return {
    title,
    note,
    source,
    columns: ["項目", ...settings.map((s) => "設定" + s)],
    rows,
  };
}
export function row(label: string, value: (setting: Setting) => Cell) {
  return [label, ...settings.map(value)];
}
export const fmt = (n: number) =>
  n.toLocaleString("ja-JP", { maximumFractionDigits: 6 });
export const pct = (n: number) => fmt(100 * n) + "%";
export const odds = (n: number) => (n ? "1/" + fmt(+(1 / n).toFixed(2)) : "—");

export function estimates(games: number): Table[] {
  const samples = settings.map((s) => sample(s, games));
  type Sample = ReturnType<typeof sample>;
  const metric = (label: string, f: (m: Sample) => string) => [
    label,
    ...samples.map(f),
  ];
  const rate = (
    label: string,
    f: (m: Sample) => number,
    base: "normal" | "games",
  ) => metric(label, (m) => odds(f(m) / m[base]) + "\n" + fmt(f(m)) + "回");
  const pass = (label: string, w: keyof Sample, n: keyof Sample) =>
    metric(
      label,
      (m) =>
        (m[n] ? pct(m[w] / m[n]) : "—") + "\n" + fmt(m[w]) + " / " + fmt(m[n]),
    );
  const source = "tools/settings-report/sample.ts · src/engine/counters.ts";
  return [
    matrix(
      "通常時の突入率",
      `各設定 ${fmt(games)}G を試行。通常時（CZを含む）のG数 ÷ 突入回数で分母を算出。下段は回数、— は未観測。高確は即練習を含む当選、公園は非表示の初回を含みます。`,
      source,
      [
        metric("通常時のゲーム数", (m) => fmt(m.normal) + "G"),
        rate("CZ 合計", (m) => m.cz, "normal"),
        rate("通常セッション", (m) => m.cz - m.high, "normal"),
        rate("超セッション", (m) => m.high, "normal"),
        rate("AT 初当たり", (m) => m.at, "normal"),
        rate("夜の公園", (m) => m.park, "normal"),
        rate("高確", (m) => m.boost, "normal"),
        rate("練習開始", (m) => m.practice, "normal"),
        rate("楽曲チャレンジ", (m) => m.song, "normal"),
        rate("スタンプカード開始", (m) => m.stamp, "normal"),
      ],
    ),
    matrix(
      "全ゲームでの出現率",
      `全G数 ÷ 回数。神社・スキルなし、ナビに従い、それ以外は左から停止。抽選シードは ${seed} と設定から生成。演出の乱数は別で、試行ごとに変動し得ます。希少な当選ほど誤差が大きくなります。`,
      source,
      [
        rate("和楽器セッション", (m) => m.extra, "games"),
        rate("上位ライブ", (m) => m.top, "games"),
        rate("大当たり", (m) => m.hits, "games"),
        rate("BIG BONUS", (m) => m.red, "games"),
        rate("W BONUS", (m) => m.double, "games"),
        rate("SKY BONUS", (m) => m.blue, "games"),
        rate("DUAL DRIVE", (m) => m.legends, "games"),
        rate("グランドフィナーレ", (m) => m.finales, "games"),
      ],
    ),
    matrix(
      "CZ 突破率",
      "判定が終わった回のみ。下段は成功回数 / 判定回数。",
      source,
      [
        pass("通常セッション", "clearance", "attempts"),
        pass("超セッション", "highClear", "highAttempts"),
        pass("和楽器セッション", "extraClear", "extraAttempts"),
      ],
    ),
    matrix(
      "機械割の試算",
      "シミュレーターと同じく全ゲームを規定BETで換算。短期試行の参考値で、調整判定には使いません。",
      source,
      [
        metric("機械割", (m) =>
          pct(1 + (m.paid - m.spent) / (m.games * wager)),
        ),
        metric("差枚", (m) => fmt(m.paid - m.spent) + "枚"),
        metric("実投入", (m) => fmt(m.spent) + "枚"),
        metric("払出", (m) => fmt(m.paid) + "枚"),
      ],
    ),
  ];
}
