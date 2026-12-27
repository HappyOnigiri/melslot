import type { GameState } from "./types.ts";

export const driveLabel = "DUAL DRIVE";
// The name is public, but the pending win must wait for the decision lever.
export function revealedDrives(s: GameState) {
  return s.legends - Number(!!s.judge?.drive);
}

// Display names of the paid bonuses. Rename a bonus here only.
export const bonusNames = {
  bonus: "BIG BONUS",
  double: "W BONUS",
  blue: "SKY BONUS",
  opening: "プロローグBONUS",
  legend: "DUAL BONUS",
} as const;
