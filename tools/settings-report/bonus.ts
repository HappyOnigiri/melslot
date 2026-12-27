import { isRole } from "../../src/engine/rules.ts";
import * as drive from "../../src/engine/parameters/drive.ts";
import * as sky from "../../src/engine/parameters/sky.ts";
import * as gift from "../../src/engine/parameters/gifts.ts";
import { amounts, openingAmount } from "../../src/engine/parameters/bonus.ts";
import { finaleGames, roles } from "../../src/engine/parameters/roles.ts";
import { bonusSetting } from "../../src/engine/settings.ts";
import type { Table as Weights } from "../../src/engine/sky.ts";
import { matrix, pct, row, type Table } from "./tables.ts";

function distribution(table: Weights) {
  const total = table.reduce((a, [, w]) => a + w, 0);
  return table.map(([v, w]) => v + "枚 " + pct(w / total)).join("　");
}
export const bonus: Table[] = [
  {
    title: "ボーナスの払い出し目標",
    note: `投入分を差し引く前の枚数。グランドフィナーレは ${finaleGames}G。`,
    source: "src/engine/parameters/bonus.ts · sky.ts · drive.ts",
    columns: ["種類", "枚数", "条件"],
    rows: [
      ["プロローグ", openingAmount, "固定"],
      ["BIG BONUS", amounts.bonus, "固定"],
      ["W BONUS", amounts.double, "固定"],
      ["SKY BONUS", sky.skyFloor + "以上", sky.mineLoads + "Gの装填と打ち上げ"],
      [
        "DUAL BONUS",
        drive.climbGames * drive.leastGain + "以上",
        "DUAL DRIVEの上乗せ合計",
      ],
    ],
  },
  {
    title: "STAR MINE",
    note: `最低保証・昇格を適用する前の抽選。装填は1Gあたり最低 ${sky.leastLoad}枚。初回の復活率は ${pct(sky.comeback)}。`,
    source: "src/engine/parameters/sky.ts",
    columns: ["抽選", "枚数と確率"],
    rows: [
      ["装填・各停止", distribution(sky.shells)],
      ["装填・弱レア役の第3停止保証", distribution(sky.rareShells)],
      ["打ち上げ", distribution(sky.finales)],
      ["打ち上げ・レア役の保証", distribution(sky.rareFinales)],
      ["復活後", distribution(sky.encores)],
    ],
  },
  {
    title: "DUAL DRIVE",
    note:
      `中段チェリー専用抽選 ${pct(drive.middleDrive[0])}、DUAL BONUS終了時の再突入抽選 ${pct(drive.repeatDrive[0])}。` +
      `保証 ${drive.climbGames}G、復活抽選 ${pct(drive.comeback)}、復活時 ${drive.comebackGames}G。枚数は最低保証の適用前。`,
    source: "src/engine/parameters/drive.ts",
    columns: [
      "層",
      "基本上昇率",
      "通常の各停止",
      "EXTRAの第3停止",
      "レア役の第3停止",
    ],
    rows: drive.stops.map((table, i) => [
      i + 1,
      i === 0
        ? "100%"
        : i + 1 === drive.climbTop
          ? "—"
          : pct(drive.rises[i - 1]),
      distribution(table),
      distribution(drive.prizes[i]),
      distribution(drive.rares[i]),
    ]),
  },
  {
    title: "DUAL BONUS 中の上乗せ",
    source: "src/engine/parameters/drive.ts",
    note: "対象役1回ごとの加算。",
    columns: ["役", "枚数と確率"],
    rows: Object.entries(drive.extraNotes).map(([role, list]) => {
      if (!isRole(role)) throw Error("未知の役 " + role);
      return [
        roles[role][0],
        list
          .map(
            ([end, v], i) =>
              v + "枚 " + pct(Math.min(end, 1) - (list[i - 1]?.[0] ?? 0)),
          )
          .join("　"),
      ];
    }),
  },
  matrix(
    "ギフト",
    `${gift.giftInterval}ptごと、上限 ${gift.livePointLimit}pt。赤は ${gift.redGifts.map((n) => n * gift.giftInterval).join("・")}pt。` +
      `白の当選率 ${pct(gift.giftBox[0])}、特殊ギフトの当選率 ${pct(gift.specialWin)}。`,
    "src/engine/parameters/gifts.ts",
    [
      row("上位・特殊ギフト選択率", (s) =>
        pct(gift.specialGiftRates[bonusSetting(s) - 1]),
      ),
    ],
  ),
  {
    title: "ライブポイント",
    note: `弱セッション目の加速抽選は上限未満で ${pct(gift.accelerateRate)}。`,
    source: "src/engine/parameters/gifts.ts",
    columns: ["役", "加速なし", "加速1", "加速2"],
    rows: (["fruit", "strong", "chance", "replay", "bell"] as const).map(
      (key) => [
        key === "fruit" ? "チェリー・スイカ" : roles[key][0],
        ...gift[key].map((list) =>
          list
            .map(
              ([start, v], i) =>
                v + "pt " + pct((list[i + 1]?.[0] ?? 1) - start),
            )
            .join("　"),
        ),
      ],
    ),
  },
];
