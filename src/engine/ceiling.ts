import { normalCeiling } from "./parameters/normal.ts";
export { normalCeiling, ceilings } from "./parameters/normal.ts";
import type { GameState } from "./types.ts";

export function activeCeiling(s: Pick<GameState, "ceiling">) {
  return s.ceiling ?? normalCeiling;
}
