import {
  maxStageGames,
  stageLengths,
  durationLimits,
} from "./parameters/normal.ts";
export {
  maxStageGames,
  stageLengths,
  boostCheckpointRates,
} from "./parameters/normal.ts";
import type { GameState, Spin } from "./types.ts";

export function boostDuration(r: number) {
  const index = durationLimits.findIndex((limit) => r < limit);
  return stageLengths[index < 0 ? stageLengths.length - 1 : index];
}

export type BoostPhase = "" | "first" | "second" | "stage" | "miss";

export function validBoostPhase(value: unknown): value is BoostPhase {
  return ["", "first", "second", "stage", "miss"].some(
    (phase) => value === phase,
  );
}

// The committed view survives the last stop, BET and reload. Rendering must
// never infer a win from the private counter during either line of dialogue.
export function boostPhase(
  s: Pick<GameState, "mode" | "cue" | "spin" | "boostView">,
): BoostPhase {
  if (s.mode !== "normal" || s.cue) return "";
  if (s.spin?.park && !s.spin.park.hidden) return "";
  if (s.spin?.boostView !== undefined) return s.spin.boostView;
  return s.boostView;
}

// Called once per accepted normal lever. Keep the proposed view on the draw
// so discarding an unfinished debug wager also discards its presentation.
export function nextBoostPhase(s: GameState): BoostPhase {
  if (s.cue) return "";
  if (s.boostView === "first") return "second";
  if (s.boost) return "stage";
  return s.boostView === "second" ? "miss" : "";
}

export function settleBoost(s: GameState, spin: Spin) {
  const awarded = spin.boost ?? 0;
  if (spin.cue) {
    s.boost = 0;
  } else if (awarded) {
    s.boost = Math.min(maxStageGames, awarded);
    if (spin.boostView === "stage") s.boost--;
  } else if (s.boost && spin.boostView !== "second") {
    s.boost--;
  }
}

export function restoreBoost(s: GameState) {
  if (!validBoostPhase(s.boostView)) throw Error("invalid stage");
  // A stage never survives outside the normal screen or into practice.
  if (s.mode !== "normal" || s.cue) s.boost = 0;
}
