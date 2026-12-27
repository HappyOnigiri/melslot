import { normalCeiling } from "./parameters/normal.ts";
export { normalCeiling, ceilings } from "./parameters/normal.ts";
import type { GameState } from "./types.ts";

export function activeCeiling(
  s: Pick<GameState, "ceiling" | "setting" | "skills">,
) {
  if (s.setting === 0 && s.skills?.levels.zeroCeiling) return 100;
  return s.ceiling ?? normalCeiling;
}
