import type { LiveSummary, GameState } from "./types.ts";
import { curtainPicture, recordPicture } from "../premiere.ts";
// The opening spin is settled before the live starts. The closing spin is
// included. Borrowing cannot affect these totals, even halfway through a run.
export function openLive(s: GameState) {
  s.live = {
    game: s.games,
    anchor: 0,
    spent: s.totalIn,
    best: s.best,
  };
}
export function liveNet(s: GameState) {
  return s.live ? s.earned - (s.totalIn - s.live.spent) : null;
}
// Misses only affect the wallet and the displayed net.
export function qualifyingNet(s: GameState) {
  return (liveNet(s) ?? 0) + (s.live?.missed ?? 0);
}
export function remainingForFinale(s: GameState) {
  return Math.max(0, 2400 + (s.live?.anchor ?? 0) - qualifyingNet(s));
}
export function readyForFinale(s: GameState, potential = 0) {
  return !!s.live && remainingForFinale(s) <= potential;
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
  if (s.resultBet || s.bonusResult) return;
  const run = latest(s);
  if (!run) return;
  // Leaving a casino seat refunds a prepayment, so MAX BET may show the same recap again.
  const last = s.pictures?.recent[0];
  const id = run.curtain ?? "end";
  if (last?.g !== run.end || last.id !== id) recordPicture(s, id, run.end);
}
const uint = (n: number) => Number.isSafeInteger(n) && n >= 0;
export function validLive(s: GameState) {
  const r = s.live;
  return (
    !r ||
    ((["game", "spent", "best"] as const).every((k) => uint(r[k])) &&
      r.game <= s.games &&
      r.spent <= s.totalIn &&
      (r.missed === undefined || uint(r.missed)) &&
      Number.isSafeInteger(r.anchor))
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
