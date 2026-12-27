import type { GameState } from "../engine/types.ts";
import { seatGames } from "../casino/rules.ts";
import type { Expression } from "../expression.ts";

// A seated player is removed from the floor's slots until they leave.
export function totalGames(s: GameState) {
  const c = s.casino;
  if (!c) return s.games;
  return (
    s.games +
    (c.normal?.games ?? 0) +
    (c.retiredGames ?? 0) +
    c.floors.reduce((sum, f) => sum + (f ? seatGames(f) : 0), 0)
  );
}
export function isMilestone(g: number) {
  return early.has(g) || (g > 1000000 && g % 1000000 === 0);
}
export function queueMilestone(s: GameState) {
  const g = totalGames(s);
  // One invitation, even if auto play crosses several milestones.
  if (isMilestone(g)) (s.casino?.normal ?? s).pendingShare = g;
}
type Greeting = readonly [Expression, string];
const early = new Map<number, Greeting>([
  [1000, ["joy", "すごーい！#達成！"]],
  [5000, ["surprise", "えっ、もう#！？"]],
  [10000, ["joy", "やったー！#突破！"]],
  [20000, ["smug", "#！息ぴったりだね！"]],
  [30000, ["laugh", "せーのっ！#おめでと！"]],
  [40000, ["sly", "ナギ、見て見て！#！"]],
  [50000, ["joy", "#！ハイタッチしよ！"]],
  [60000, ["surprise", "えっ、#も遊んだの！？"]],
  [70000, ["smug", "#！ラッキーセブン！"]],
  [80000, ["joy", "#！パチパチパチ〜！"]],
  [90000, ["surprise", "#！次はひと桁増えるよ！"]],
  [100000, ["shy", "#！ここまで来たね！"]],
  [150000, ["joy", "#！お祝いに一曲！"]],
  [200000, ["joy", "#！両手でハイタッチ！"]],
  [250000, ["joy", "#！にっこにこだよ！"]],
  [300000, ["joy", "#！ドドンとお祝い！"]],
  [350000, ["shy", "#！一緒だと早いね"]],
  [400000, ["smug", "#！太鼓判、ドンッ！"]],
  [450000, ["smug", "#！見事ですっ！"]],
  [500000, ["joy", "#！じゃじゃーん！"]],
  [600000, ["joy", "#！せーの、カンパイ！"]],
  [700000, ["joy", "#！拍手、聞こえる？"]],
  [800000, ["joy", "#！ハイターッチ！"]],
  [900000, ["surprise", "#！100万が見えた！"]],
  [1000000, ["shy", "#！遊んでくれてありがと！"]],
]);
const loop: Greeting[] = [
  ["joy", "#！やったねっ！"],
  ["surprise", "えっ、もう#！？"],
  ["smug", "#！さすがだね！"],
  ["sly", "見て見て、#！"],
  ["laugh", "#！にっこにこ！"],
  ["shy", "#！うれしいな"],
  ["joy", "#！おめでとっ！"],
  ["smug", "#！最高だね！"],
  ["surprise", "わあっ、#！"],
  ["joy", "#！ハイタッチ！"],
];
export function greeting(g: number) {
  const millions = g / 1000000;
  // The 10-million and 100-million greetings do not consume a rotation.
  const [mood, pattern] =
    early.get(g) ??
    (millions % 100 === 0
      ? (["surprise", "#！夢みたい！"] as const)
      : millions % 10 === 0
        ? (["smug", "#！伝説だね！"] as const)
        : loop[(millions - 2 - Math.floor(millions / 10)) % loop.length]);
  const oku = Math.floor(g / 1e8),
    man = (g % 1e8) / 1e4;
  const label =
    g < 10000 ? String(g) : (oku ? oku + "億" : "") + (man ? man + "万" : "");
  return { mood, text: pattern.replace("#", label + "G") };
}
