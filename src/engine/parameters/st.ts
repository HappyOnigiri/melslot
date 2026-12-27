// The thresholds are cumulative against one roll. A conversion can be
// empty, but a winning roll outside HOLD always starts a conversion.
export const conversion = {
  replay: { part: 0, win: [0.1, 0.25, 1], display: 0.4 },
  cherry: { part: 1, win: [0.4, 0.5, 1], display: 1 },
  melon: { part: 2, win: [0.4, 0.5, 1], display: 1 },
  chance: { part: 3, win: [0.2, 0.3, 1], display: 0.7 },
  strong: { part: 3, win: [1, 1, 1], display: 1 },
};

// Weights on the winning intervals of the first and the encore section.
// Settings 1 to 5 share theirs between regular and upper lives.
export const sectionWeights = {
  1: { main: 1.2, st: 1 },
  2: { main: 1.2, st: 1 },
  3: { main: 1.25, st: 1 },
  4: { main: 1.35, st: 1 },
  5: { main: 1.4, st: 1 },
  6: { main: 1.413, st: 0.92 },
} as const;
export const upperWeights = { main: 1.493, st: 1.05 } as const;
export const rocketStart = [1, 1.1, 1.2, 1.3] as const;
export const encoreBoost = [1, 1.05, 1.1, 1.15] as const;
export const rushGames = { intro: 20, main: 50, st: 10 } as const;

export const replayUpgrade = 0.095;
export const rareUpgrade = 0.5;
export const drumRate = 0.5;
