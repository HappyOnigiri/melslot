// 通常時の抽選。すべてレバー時に確定し、第3停止まで結果を spin に保持する。
// direct はレア役1回が直撃につながる確率の分母。
export const normalRates = {
  1: {
    chanceBoost: 0.383,
    boost151: 0.5,
    direct: 975,
    shorter: [0.008, 0.023, 0.012],
    high: 0.026,
  },
  2: {
    chanceBoost: 0.383,
    boost151: 0.5,
    direct: 825,
    shorter: [0.008, 0.027, 0.012],
    high: 0.03,
  },
  3: {
    chanceBoost: 0.391,
    boost151: 0.5,
    direct: 670,
    shorter: [0.012, 0.031, 0.016],
    high: 0.039,
  },
  4: {
    chanceBoost: 0.41,
    boost151: 0.547,
    direct: 468,
    shorter: [0.02, 0.051, 0.023],
    high: 0.042,
  },
  5: {
    chanceBoost: 0.43,
    boost151: 0.586,
    direct: 338,
    shorter: [0.027, 0.07, 0.031],
    high: 0.051,
  },
  6: {
    chanceBoost: 0.449,
    boost151: 0.625,
    direct: 271,
    shorter: [0.035, 0.078, 0.047],
    high: 0.08,
  },
} as const;
export const fourthCeilingRate = 0.074;
export const fruitBoost = [0.5, 0.6, 0.7, 0.8] as const;
export const chanceBoostSkills = [0.55, 0.65, 0.75] as const;
export const superSessionSkills = [0.12, 0.16, 0.24] as const;
export const checkpointCardRate = 0.047;
// The practice ahead of the ceiling has to end before the omen begins. The
// longest one takes 22 games: both halves with a song after each.
export const ceilingLead = 26;

export const normalCeiling = 850;
export const ceilings = [250, 400, 600, 750, normalCeiling] as const;

export const maxStageGames = 32;
export const stageLengths = [16, 20, 24, 28, maxStageGames];
export const boostCheckpointRates: Readonly<
  Partial<Record<number, number | "setting">>
> = { 51: 0.5, 151: "setting", 301: 1, 501: 0.5, 701: 0.25 };
export const durationLimits = [0.25, 0.6, 0.8, 0.92, 1] as const;
export const stampCapacity = 12;
export const stampBase = 0.14;
export const stampStep = 0.015;
export const settingZeroNormalScale = 0.86;
export const pledgeGames = 3;
export const shrineThreshold = 100;
