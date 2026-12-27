import { photos } from "../album/catalog.ts";
import { shortTitle } from "../brand.ts";
import { floorNet } from "../casino/floors.ts";
import { medalDifference } from "../engine/medals.ts";
import type { GameState } from "../engine/types.ts";
import { prizes } from "../prizes/catalog.ts";
import { skills } from "../skills/catalog.ts";
import { levelOf } from "../skills/progress.ts";
import { totalGames } from "./milestones.ts";

// For X and the clipboard. The preview draws this symbol as an inline icon.
export const slotEmoji = "\u{1F3B0}";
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
export function score(s: GameState) {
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
  const text = [
    slotEmoji + " " + shortTitle,
    "",
    "累計収支　" + signed(net) + "枚",
    "総回転数　" + format(games) + "G",
    ...stats.map(([label, count, total]) => label + "　" + count + total),
    "",
    "#" + shortTitle,
  ].join("\n");
  return {
    net,
    games,
    stats,
    text,
    moon: s.prizes?.owned.includes("ticket") ?? false,
  };
}
export type Score = ReturnType<typeof score>;
