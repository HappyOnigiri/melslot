// Common to the reels, the ST conversion calculation and the simulator.
// Preserve the exact subtraction order, including at interval boundaries.
export const triggerRates = {
  middleCherry: 1 / 16384,
  strong: 1 / 728.2,
  cherry: 1 / 89.2,
  melon: 1 / 89.2,
  chance: 1 / 50.3,
  replay: 1 / 7.3,
} as const;
// Every state shares this rate. Outside a bonus the player is not told how to
// stop a bell, so most of them pay a single medal.
export const bellRate = 0.726;
// One common bell per this many games, by setting. It pays in full however the
// reels are stopped. The other bells need a stop order.
export const commonBellGames = {
  1: 95.8,
  2: 95.8,
  3: 95.8,
  4: 87.6,
  5: 83.2,
  6: 79.1,
} as const;

export const finaleGames = 5;
export const defaultSetting = 1;
export const productionSetting = 6;

export const roles = {
  miss: ["ハズレ", 0],
  bell: ["ベル", 15, 1],
  replay: ["リプレイ", 0, 6],
  cherry: ["チェリー", 2, 2],
  middleCherry: ["中段チェリー", 15, 2],
  melon: ["スイカ", 5, 4],
  chance: ["弱セッション目", 1, 7],
  strong: ["強セッション目", 1],
  premium: ["プレミア", 0, 0],
} as const;

export const maxPayout = Math.max(
  ...Object.values(roles).map(([, pay]) => pay),
);
export const wager = 3;
export const startingMedals = 500;
export const loanMedals = 500;
export const graphInterval = 10;
export const graphLimit = 201;

export const spilledBell = 1;
