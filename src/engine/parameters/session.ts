import type { Party } from "../types.ts";
export const sessionGames = {
  cz: 8,
  high: 8,
  extra: 8,
} as const satisfies Record<Party, number>;

// Eight attempts plus paying extensions. Calibrated against the previous
// 8-spin draw for each setting, including the last game's rare-role guarantee.
export const rates = {
  // Match the old 10-game festival including its last-game revival.
  extra: [0.48348, 0.488892, 0.493461, 0.501547, 0.506592, 0.462257, 0.443525],
  // Settings 1 to 7 are tuned to meet the payout targets in docs/balance.md.
  cz: [0, 0.366, 0.369, 0.369, 0.372, 0.366, 0.322, 0.379],
  high: [0, 0.56433, 0.5704, 0.57554, 0.58464, 0.59033, 0.54063, 0.51546],
};
export const lockRate = 0.25;
export const openingFloor = [0, 0.6, 0.8, 1] as const;
export const festivalBoost = [0, 0.03, 0.06, 0.1] as const;
export const sectionBonus = 0.12;
