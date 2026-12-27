import { photos } from "../album/catalog.ts";
import { shortTitle } from "../brand.ts";
import { rateOf } from "../casino/rules.ts";
import { floorNet } from "../casino/floors.ts";
import { medalDifference } from "../engine/medals.ts";
import type { GameState, LiveSummary } from "../engine/types.ts";
import { prizes } from "../prizes/catalog.ts";
import { skills } from "../skills/catalog.ts";
import { levelOf } from "../skills/progress.ts";
import type { ShareLine } from "./lines.ts";
import { isExpression } from "../expression.ts";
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
export const postFields = [
  ["skills", "取得スキル", skills.length, "種類"],
  ["prizes", "獲得景品", prizes.length, "点"],
  ["achievements", "実績解除", photos.size, "件"],
] as const;

export interface Post {
  net: number;
  games: number;
  skills: number;
  prizes: number;
  achievements: number;
  line: ShareLine;
  moon: boolean;
  live?: number;
}

export function validPost(value: unknown): value is Post {
  if (!value || typeof value !== "object") return false;
  const post = value as Partial<Post>;
  const count = (n: unknown, max = Number.MAX_SAFE_INTEGER) =>
    typeof n === "number" && Number.isSafeInteger(n) && n >= 0 && n <= max;
  const line = post.line;
  return (
    Number.isSafeInteger(post.net) &&
    count(post.games) &&
    postFields.every(([key, , max]) => count(post[key], max)) &&
    (post.live === undefined || count(post.live)) &&
    typeof post.moon === "boolean" &&
    !!line &&
    (line.player === "M" || line.player === "N") &&
    isExpression(line.mood) &&
    typeof line.text === "string" &&
    !!line.text.trim() &&
    line.text.length <= 32 &&
    !/[\r\n]/.test(line.text)
  );
}

export function gamePost(s: GameState): Post {
  const home = s.casino?.normal ?? s;
  const net = playNet(s);
  return {
    net,
    games: totalGames(s),
    skills: skills.filter(({ id }) => levelOf(home, id) > 0).length,
    prizes: s.prizes?.owned.length ?? 0,
    achievements: s.album?.unlocked.length ?? 0,
    line: shareLine(s, net),
    moon: s.prizes?.owned.includes("ticket") ?? false,
  };
}

export function score(s: GameState, live?: Pick<LiveSummary, "paid">) {
  const post = gamePost(s);
  if (live) post.live = live.paid * rateOf(s);
  return formatPost(post);
}

export function formatPost(post: Post) {
  const { net, games, line, live } = post;
  const stats = postFields.map(
    ([key, label, total, unit]) =>
      [label, post[key], "/" + total + unit] as const,
  );
  const name = line.player === "M" ? "メル" : "ナギ";
  const text = [
    shortTitle + "で遊んだよ！",
    ...(live !== undefined ? ["ライブRUSHで" + format(live) + "枚獲得！"] : []),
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
    line,
    moon: post.moon,
    ...(live !== undefined ? { live } : {}),
    stats,
    text,
    name,
  };
}
export type Score = ReturnType<typeof score>;
