import { photos } from "../album/catalog.ts";
import { shortTitle } from "../brand.ts";
import { rateOf } from "../casino/rules.ts";
import { floorNet } from "../casino/floors.ts";
import { medalDifference } from "../engine/medals.ts";
import type { GameState, LiveSummary } from "../engine/types.ts";
import { prizes } from "../prizes/catalog.ts";
import { skills } from "../skills/catalog.ts";
import { levelOf } from "../skills/progress.ts";
import { shareLine } from "./voice.ts";
import { queueMilestone, totalGames } from "./milestones.ts";

// Keep the actual emoji in X and clipboard text, including the slot icon.
export const icons = [
  "\u{1F4B0}",
  "\u{1F3B0}",
  "\u26A1",
  "\u{1F381}",
  "\u{1F3C6}",
];
export const format = (n: number) => n.toLocaleString("ja-JP");
export const signed = (n: number) => (n > 0 ? "+" : "") + format(n);

export function playNet(s: GameState) {
  const c = s.casino;
  let net = medalDifference(s);
  if (!c) return net;
  if (c.normal) net += medalDifference(c.normal);
  return (
    net +
    c.retired +
    c.floors.reduce((sum, f, k) => sum + (f ? floorNet(f, k) : 0), 0)
  );
}
// Called once at the third stop for both manual and skipped games.
export function settleShare(s: GameState) {
  queueMilestone(s);
  if (!(s.casino?.normal ?? s).shareVoice) return;
  shareLine(s, playNet(s));
}
// Only MAX BET revealing a new live TOTAL reaches this callback.
export function liveResultShare(s: GameState) {
  shareLine(s, playNet(s), true);
}
export function score(s: GameState, live?: Pick<LiveSummary, "paid">) {
  const home = s.casino?.normal ?? s;
  const stats = [
    [
      "取得スキル",
      skills.filter(({ id }) => levelOf(home, id) > 0).length,
      "/" + skills.length + "種類",
    ],
    ["獲得景品", s.prizes?.owned.length ?? 0, "/" + prizes.length + "点"],
    ["実績解除", s.album?.unlocked.length ?? 0, "/" + photos.size + "件"],
  ] as const;
  const net = playNet(s),
    games = totalGames(s);
  const line = shareLine(s, net);
  const name = line.player === "M" ? "メル" : "ナギ";
  const text = [
    shortTitle + "で遊んだよ！",
    ...(live
      ? ["ライブRUSHで" + format(live.paid * rateOf(s)) + "枚獲得！"]
      : []),
    "",
    icons[0] + " 累計収支　" + signed(net) + "枚",
    icons[1] + " 総回転数　" + format(games) + "G",
    ...stats.map(
      ([label, count, total], i) =>
        icons[i + 2] + " " + label + "　" + count + total,
    ),
    "",
    name + "「" + line.text + "」",
    "",
    "#" + shortTitle,
  ].join("\n");
  return {
    net,
    games,
    stats,
    text,
    line,
    name,
    moon: s.prizes?.owned.includes("ticket") ?? false,
  };
}
export type Score = ReturnType<typeof score>;
