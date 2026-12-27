import type { Role } from "../types.ts";
import type { Table } from "../sky.ts";
export const climbGames = 10;
export const comebackGames = 3;
/** From inside the clouds to the moon. The first game always leaves them. */
export const climbTop = 6;
/** Each of the ten games adds at least this much, 500 medals in all. */
export const leastGain = 50;
/** A game on the moon adds at least this much. */
export const leastMoonGain = 100;

/** What one stop adds in every layer. Without a rare role it is 100 at most. */
export const stops: readonly Table[] = [
  [
    [10, 58],
    [20, 32],
    [30, 10],
  ],
  [
    [10, 46],
    [20, 34],
    [30, 16],
    [50, 4],
  ],
  [
    [10, 28],
    [20, 34],
    [30, 24],
    [50, 12],
    [100, 2],
  ],
  [
    [10, 12],
    [20, 30],
    [30, 30],
    [50, 21],
    [100, 7],
  ],
  [
    [20, 20],
    [30, 32],
    [50, 33],
    [100, 15],
  ],
  [
    [30, 25],
    [50, 45],
    [100, 30],
  ],
];
/** What a third stop adds alone, for a small role after the ten games. */
export const prizes: readonly Table[] = [
  [[50, 1]],
  [
    [50, 85],
    [100, 15],
  ],
  [
    [50, 60],
    [100, 40],
  ],
  [
    [50, 30],
    [100, 70],
  ],
  [
    [50, 10],
    [100, 90],
  ],
  [[100, 100]],
];
/** What the third stop of a rare role adds, whether they climb or not. It is
    300 at most. */
export const rares: readonly Table[] = [
  [
    [50, 60],
    [100, 40],
  ],
  [
    [50, 40],
    [100, 55],
    [200, 5],
  ],
  [
    [100, 75],
    [200, 22],
    [300, 3],
  ],
  [
    [100, 50],
    [200, 38],
    [300, 12],
  ],
  [
    [200, 65],
    [300, 35],
  ],
  [
    [200, 40],
    [300, 60],
  ],
];
/** Chance of the next layer in one game, from the second layer on. The first
    game always leaves the clouds. */
export const rises = [0.31, 0.29, 0.26, 0.21];
export const comeback = 0.1;

export const relaunch = [comeback, 0.2, 0.35, 0.5] as const;
export const moonWeights = [30, 40, 50, 60] as const;
export const middleDrive = [0.125, 0.18, 0.25, 0.35] as const;
export const repeatDrive = [1 / 32, 0.05, 0.07, 0.1] as const;

export const middleGain = 500;
type ExtraNotes = readonly (readonly [below: number, medals: number])[];
const fruitNotes = [
  [0.625, 30],
  [0.875, 50],
  [Infinity, 100],
] as const;
export const extraNotes: Partial<Record<Role, ExtraNotes>> = {
  cherry: fruitNotes,
  melon: fruitNotes,
  strong: [
    [0.5, 100],
    [Infinity, 300],
  ],
  middleCherry: [[Infinity, middleGain]],
};
