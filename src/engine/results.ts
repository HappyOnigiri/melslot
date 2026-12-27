import { maxPayout, roles, wager } from "./parameters/roles.ts";
import type { LiveSummary, GameState } from "./types.ts";
import { curtainPicture, recordPicture } from "../premiere.ts";
// The opening spin is settled before the live starts. The closing spin is
// included. Borrowing cannot affect these totals, even halfway through a run.
export function openLive(s: GameState) {
  s.live = {
    game: s.games,
    spent: s.totalIn,
    best: s.best,
  };
}
export function liveNet(s: GameState) {
  return s.live ? s.earned - (s.totalIn - s.live.spent) : null;
}
// Even after a replay the next stop can add at most 15. Cut immediately at
// 2,386 or above, so the last possible starting balance is 2,385.
export const finaleThreshold = 2400 - maxPayout + 1;
export const earlyFinale = 2000;
export const upperCutThreshold = 1000;
// One neutral game for the upper CZ success card, before the new ST is drawn.
export function preparingUpper(s: Pick<GameState, "mode" | "intervalNet">) {
  return s.mode === "rush" && s.intervalNet === null;
}
// Reserve one regular wager per 15 medals. Once announced, a missed bell
// or a run of empty games cannot revoke the finale.
export function lockFinale(s: GameState) {
  if (s.mode !== "bonus") {
    if (s.finaleLocked) delete s.finaleLocked;
    return;
  }
  if (
    s.left > 0 &&
    s.intervalNet !== null &&
    s.left * (roles.bell[1] - wager) >= remainingForFinale(s) * roles.bell[1]
  )
    s.finaleLocked = true;
}
export const lossThreshold = -1000;
export function remainingForFinale(s: GameState) {
  return Math.max(0, finaleThreshold - (s.intervalNet ?? 0));
}
export function closeLive(s: GameState) {
  const live = s.live;
  if (!live) return;
  const summary: LiveSummary = {
    end: s.games,
    games: s.games - live.game,
    paid: s.earned,
    net: s.earned - (s.totalIn - live.spent),
    chain: s.chain,
    upper: s.upper,
    best: s.earned > live.best,
  };
  const curtain = s.casino?.normal ? undefined : curtainPicture(s.setting);
  if (curtain) summary.curtain = curtain;
  s.lives.unshift(summary);
  if (s.lives.length > 10) s.lives.pop();
  s.live = null;
}
export function latest(s: GameState) {
  // Resetting play preserves the history but clears the settled reel result.
  if (s.spin || !s.lastRole) return null;
  const run = s.lives[0];
  if (!run) return null;
  // The last CZ stop closes the run. Offer its recap only after the
  // following game has revealed and settled the loss.
  if (s.verdict?.kind === "extra" && !s.verdict.won) return null;
  if (s.resultNotice?.kind === "extra" && !s.resultNotice.won)
    return run.end === s.games - 1 ? run : null;
  return s.mode === "normal" && run.end === s.games ? run : null;
}
export function hasBetResult(s: GameState) {
  return !s.spin && !!(s.bonusResult || latest(s));
}
// A closed run may still be behind the losing CZ. Publish the picture on
// MAX BET, or on the next accepted lever if auto skipped that screen.
export function recordRecap(s: GameState) {
  if (s.resultBet || s.bonusResult) return false;
  const run = latest(s);
  if (!run) return false;
  // Leaving a casino seat refunds a prepayment, so MAX BET may show the same recap again.
  const last = s.pictures?.recent[0];
  const id = run.curtain ?? "end";
  if (last?.g === run.end && last.id === id) return false;
  recordPicture(s, id, run.end);
  return true;
}
const uint = (n: number) => Number.isSafeInteger(n) && n >= 0;
export function validLive(s: GameState) {
  const r = s.live;
  return (
    !r ||
    ((["game", "spent", "best"] as const).every((k) => uint(r[k])) &&
      r.game <= s.games &&
      r.spent <= s.totalIn)
  );
}
export function validSummary(r: LiveSummary) {
  return (
    !!r &&
    (["end", "paid", "chain"] as const).every((k) => uint(r[k])) &&
    uint(r.games) &&
    Number.isSafeInteger(r.net) &&
    typeof r.upper === "boolean" &&
    typeof r.best === "boolean"
  );
}
