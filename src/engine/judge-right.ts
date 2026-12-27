import { cutoffs, blueSix, blueBase, blueStep } from "./parameters/bonus.ts";
import { bonusSetting } from "./settings.ts";
import type { GameState, JudgeRight, Setting } from "./types.ts";

export function doubleRate(setting: Setting) {
  return cutoffs[Math.min(bonusSetting(setting), 6) - 1];
}
export function blueRate(actual: Setting, upper: boolean) {
  const setting = bonusSetting(actual);
  if (setting === 6) return upper ? blueSix.upper : blueSix.normal;
  return (
    (upper ? blueBase.upper : blueBase.normal) +
    (setting >= 6 ? 0 : (setting - 1) * blueStep)
  );
}

// Winning a story grants a floor, not a preselected colour. Further
// conversions can improve those odds without fixing the final blue seven.
export function rightFor(s: GameState, middle = false): JudgeRight {
  return middle
    ? { floor: "double", middle: true }
    : { floor: s.upper || s.doubleNext ? "double" : "bonus" };
}

export function improveRight(right: JudgeRight): JudgeRight {
  if (right.floor === "bonus") return { floor: "double" };
  if (right.boost === 2) return right;
  return { ...right, boost: right.boost ? 2 : 1 };
}

export function validRight(right: JudgeRight) {
  return (
    !!right &&
    typeof right === "object" &&
    (right.floor === "bonus" || right.floor === "double") &&
    (right.boost === undefined ||
      (right.floor === "double" && (right.boost === 1 || right.boost === 2))) &&
    (right.middle === undefined ||
      (Object.is(right.middle, true) && right.floor === "double"))
  );
}
export function validStoryRight(right: JudgeRight) {
  return (
    validRight(right) &&
    Object.keys(right).every((key) =>
      ["floor", "boost", "middle"].includes(key),
    )
  );
}
