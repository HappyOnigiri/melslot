import type { Table } from "../sky.ts";
export const mineLoads = 3;
/** One game loads at least this much, and the closing shell adds its own. */
export const leastLoad = 50;
export const leastFinale = 150;
/** The rules above add up to the least a blue seven can pay. */
export const skyFloor = mineLoads * leastLoad + leastFinale;
export const shellValues = [10, 20, 30, 50, 100, 200] as const;
export const shells: Table = [
  [10, 42],
  [20, 34],
  [30, 18.5],
  [50, 4],
  [100, 1.45],
  [200, 0.05],
];
export const rareShells: Table = [
  [50, 1],
  [100, 1],
];
export const finales: Table = [
  [leastFinale, 56.5],
  [200, 38.5],
  [250, 4.5],
  [300, 0.5],
];
export const rareFinales: Table = [
  [200, 72],
  [250, 24],
  [300, 4],
];
export const comeback = 0.08;
// The round after a comeback closes with a smaller shell.
export const encores: Table = [
  [50, 95],
  [100, 5],
];

export const mineRevival = [comeback, 0.2, 0.35, 0.5] as const;
