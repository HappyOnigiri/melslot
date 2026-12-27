import { rateOf } from "../casino/rules.ts";
import type { GameState } from "./types.ts";

export const wager = 3;
export const startingMedals = 500;
export const loanMedals = 500;
export const graphInterval = 10;
export const graphLimit = 201;

export function needsMedals(
  s: Pick<GameState, "coins" | "bet" | "replay" | "casino">,
) {
  return !s.bet && !s.replay && s.coins < wager * rateOf(s);
}

export function payWager(s: Pick<GameState, "coins" | "totalIn" | "casino">) {
  s.coins -= wager * rateOf(s);
  s.totalIn += wager;
}

export function medalDifference(
  s: Pick<
    GameState,
    "coins" | "loan" | "skills" | "prizes" | "casino" | "totalOut" | "totalIn"
  >,
) {
  if (s.casino) return (s.totalOut - s.totalIn) * rateOf(s);
  return (
    s.coins +
    (s.skills?.spent ?? 0) +
    (s.prizes?.spent ?? 0) -
    startingMedals -
    s.loan
  );
}
