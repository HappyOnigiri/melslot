import { checkpointRate, roleBoostRate } from "../../src/engine/normal.ts";
import {
  standardSetting,
  bonusSetting,
  type Setting,
} from "../../src/engine/settings.ts";
import * as n from "../../src/engine/parameters/normal.ts";
import * as p from "../../src/engine/parameters/practice.ts";
import * as cz from "../../src/engine/parameters/session.ts";
import * as r from "../../src/engine/parameters/roles.ts";
import { conversion, rushGames } from "../../src/engine/parameters/st.ts";
import {
  practiceRate,
  hintNames,
  challenges,
} from "../../src/engine/practice.ts";
import { stampRate } from "../../src/engine/stamp.ts";
import { parkRate } from "../../src/engine/park.ts";
import { sectionRate, sections } from "../../src/engine/session-run.ts";
import { blueRate, doubleRate } from "../../src/engine/judge-right.ts";
import { chances, isTrigger } from "../../src/engine/st-trigger.ts";
import { initial } from "../../src/engine/game.ts";
import { symbols, isRole } from "../../src/engine/rules.ts";
import { strips, stopCount, period } from "../../src/engine/reels.ts";
import { matrix, row, pct, odds, type Table } from "./tables.ts";

const normal = (s: Setting) => n.normalRates[standardSetting(s)];
const scale = (s: Setting) => (s === 0 ? n.settingZeroNormalScale : 1);
const rates = {
  ...r.triggerRates,
  bell: r.bellRate,
  miss:
    1 - r.bellRate - Object.values(r.triggerRates).reduce((a, b) => a + b, 0),
};
const base = "src/engine/parameters/";
export const basic: Table[] = [
  {
    title: "小役の成立率と配当",
    source: base + "roles.ts",
    note: `初期 ${r.startingMedals}枚、貸出 ${r.loanMedals}枚、BET ${r.wager}枚。ベルは共通と押し順の合計。押し順を外すと ${r.spilledBell}枚。`,
    columns: ["成立役", "成立率", "分数表示", "入賞時の枚数"],
    rows: Object.entries(rates).map(([key, rate]) => {
      if (!isRole(key)) throw Error("未知の役 " + key);
      const [name, pay] = r.roles[key];
      return [name, pct(rate), odds(rate), pay];
    }),
  },
  matrix(
    "設定の参照先と共通ベル",
    "通常時の設定差とボーナスの参照先は別です。CZの通常・超は実設定を使います。",
    "src/engine/settings.ts · " + base + "roles.ts",
    [
      row("通常時の参照設定", standardSetting),
      row("ボーナスの参照設定", bonusSetting),
      row("共通ベル", (s) => "1/" + r.commonBellGames[standardSetting(s)]),
    ],
  ),
  {
    title: "リール配列",
    source: "src/engine/reels.ts",
    note: `1周 ${period}ms。図柄は配列表の上から順に記載。`,
    columns: ["コマ", "左", "中", "右"],
    rows: strips[0].map((_, i) => [
      stopCount - i,
      ...strips.map((strip) => symbols[strip[i]]),
    ]),
  },
];

export const ordinary: Table[] = [
  matrix(
    "高確への移行率",
    "規定Gと成立役の各抽選が有効な場合。重なったときは規定Gの抽選を先に行います。",
    base + "normal.ts",
    [
      ...Object.keys(n.boostCheckpointRates).map((g) =>
        row(g + "G", (s) => pct(checkpointRate(s, Number(g)))),
      ),
      row("弱セッション目", (s) => pct(roleBoostRate(s, "chance"))),
      row("チェリー・スイカ", (s) => pct(roleBoostRate(s, "cherry"))),
      row("強セッション目", (s) => pct(roleBoostRate(s, "strong"))),
    ],
  ),
  {
    title: "高確・夜の公園の長さ",
    note: "開始時の振り分け。途中の当選などで終了することがあります。",
    source: base + "normal.ts",
    columns: ["ゲーム数", "選択率"],
    rows: n.stageLengths.map((g, i) => [
      g + "G",
      pct(n.durationLimits[i] - (n.durationLimits[i - 1] ?? 0)),
    ]),
  },
  matrix(
    "夜の公園から練習へ",
    "規定Gの訪問時に練習を予約する確率。滞在中の追加抽選を含みません。",
    base + "practice.ts",
    p.parkGates.map((g) => row(g + "G", (s) => pct(parkRate(g, s)))),
  ),
  matrix(
    "練習・セッションの抽選",
    `規定練習は ${p.practiceCheckpointGame}G と天井の ${n.ceilingLead}G 前。高確・公園で強セッション目なら練習へ進み、別途当選を判定。色は練習中の1マスごとの当選率です。`,
    base + "practice.ts · normal.ts",
    [
      row("弱セッション目・チェリー・スイカ → 練習", (s) =>
        pct(p.weakPractice * scale(s)),
      ),
      row("強セッション目 → 当選", (s) => pct(s === 0 ? 0 : p.strongWin)),
      ...([0, 1, 2, 3] as const).map((i) =>
        row("練習マス・" + hintNames[i], (s) => pct(practiceRate(i, s))),
      ),
      row("当選時の超セッション振り分け", (s) =>
        s === 0 ? "—" : pct(normal(s).high),
      ),
      row("満タンで当選", (s) => pct(stampRate(s))),
      row("レア役で直撃", (s) => (s === 0 ? "0%" : "1/" + normal(s).direct)),
    ],
  ),
  {
    title: "スタンプカード",
    note: `カード未所持時の付与抽選。リプレイで進み、${n.stampCapacity}個で満タン。`,
    source: base + "practice.ts · normal.ts",
    columns: ["契機", "付与率"],
    rows: [
      ...p.parkGates.map((g) => [
        "夜の公園から練習を予約・" + g + "G",
        pct(p.cards[g]),
      ]),
      [
        "規定練習・" + p.practiceCheckpointGame + "G",
        pct(n.checkpointCardRate),
      ],
    ],
  },
  {
    title: "練習ルートと楽曲選択",
    source: base + "practice.ts",
    note: "ルートは練習開始時、楽曲はその回の成否に応じて抽選。",
    columns: ["条件", "候補", "振り分け"],
    rows: [
      [
        "練習開始",
        "短縮 / 後半へ直行 / 再挑戦",
        [
          p.shortRouteRate,
          p.skipRouteLimit - p.shortRouteRate,
          1 - p.skipRouteLimit,
        ]
          .map(pct)
          .join(" / "),
      ],
      ...(
        [
          ["成功", p.winDrumLimit, p.winGuitarLimit],
          ["失敗", p.loseDrumLimit, p.loseGuitarLimit],
        ] as const
      ).map(([name, a, b]) => [
        name,
        Object.values(challenges)
          .map((c) => c[0])
          .join(" / "),
        [a, b - a, 1 - b].map(pct).join(" / "),
      ]),
    ],
  },
  matrix(
    "天井の振り分け",
    `再抽選時のみ。初期・上位終了は ${n.normalCeiling}G、和楽器失敗後は ${n.ceilings[0]}G、初回ST終了時は ${n.ceilings[2]}G。予告は ${n.pledgeGames}G。`,
    base + "normal.ts",
    n.ceilings.map((g, i) =>
      row(g + "G", (s) => {
        const a = [...normal(s).shorter, n.fourthCeilingRate];
        return pct(a[i] ?? 1 - a.reduce((x, y) => x + y, 0));
      }),
    ),
  ),
];

export const live: Table[] = [
  matrix(
    "CZ のパート突破率",
    `全${sections.length}パート。残りGあり・保証なしの基本値。共通ベル・リプレイは ${cz.sectionBonus * 100}ポイント加算。レア役は当該パートを突破。設定0の通常・超は天井以外で最終パートを突破できません。`,
    base + "session.ts",
    (["cz", "high", "extra"] as const).map((k) =>
      row(
        { cz: "通常", high: "超", extra: "和楽器" }[k] +
          "セッション " +
          cz.sessionGames[k] +
          "G",
        (s) => pct(sectionRate(s, k)),
      ),
    ),
  ),
  matrix(
    "LIVE JUDGE の振り分け",
    "昇格・スキルなし。通常はW保証なし、上位はW以上保証。",
    base + "bonus.ts",
    [
      row("通常・BIG BONUS", (s) => pct(1 - doubleRate(s))),
      row("通常・W BONUS", (s) => pct(doubleRate(s) - blueRate(s, false))),
      row("通常・SKY BONUS", (s) => pct(blueRate(s, false))),
      row("上位・W BONUS", (s) => pct(1 - blueRate(s, true))),
      row("上位・SKY BONUS", (s) => pct(blueRate(s, true))),
    ],
  ),
  ...(["intro", "main", "st"] as const).map((phase) => {
    const game = initial();
    game.phase = phase;
    return matrix(
      { intro: "初回ST", main: "ライブ前半", st: "アンコール" }[phase] +
        " " +
        rushGames[phase] +
        "G",
      "成立役ごとの当選率。追加ランプなしで、楽器・上位・アンコールの補正を適用。",
      base + "st.ts",
      (["ドラム", "ギター", "上位"] as const).flatMap((track) => {
        if (phase === "intro" && track === "上位") return [];
        return Object.keys(conversion)
          .filter(isTrigger)
          .map((role) =>
            row(track + "・" + r.roles[role][0], (s) => {
              game.setting = s;
              game.track = track === "ギター" ? "guitar" : "drum";
              game.upper = track === "上位";
              return pct(chances(game, role).chance);
            }),
          );
      }),
    );
  }),
];
