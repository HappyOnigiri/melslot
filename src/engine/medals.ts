import { wager } from "./parameters/roles.ts";
export {
  wager,
  startingMedals,
  loanMedals,
  graphInterval,
  graphLimit,
} from "./parameters/roles.ts";
import { rateOf } from "../casino/rules.ts";
import type { GameState } from "./types.ts";

export function needsMedals(
  s: Pick<GameState, "coins" | "bet" | "replay" | "casino">,
) {
  return !s.bet && !s.replay && s.coins < wager * rateOf(s);
}

export function payWager(s: Pick<GameState, "coins" | "totalIn" | "casino">) {
  s.coins -= wager * rateOf(s);
  s.totalIn += wager;
}

// Only wagers and payouts move the graph. A debug wallet edit, a loan,
// or a change to the collection must never appear as a win.
export function medalDifference(
  s: Pick<GameState, "casino" | "totalOut" | "totalIn">,
) {
  return (s.totalOut - s.totalIn) * rateOf(s);
}
