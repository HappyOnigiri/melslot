import {
  conversion,
  sectionWeights,
  upperWeights,
  rocketStart,
  encoreBoost,
} from "./parameters/st.ts";
import { levelOf } from "../skills/progress.ts";
import { bonusSetting, standardSetting } from "./settings.ts";
import { triggerRates } from "./draw-role.ts";
import type { GameState } from "./types.ts";

// Temporary ST lamps survive a failed phrase. The instrument and the final
// section impose a floor, so resetting temporary ones never dims them.
export function level(s: GameState, i: number) {
  if (
    (i === 1 && (s.track === "drum" || s.upper)) ||
    (i === 2 && (s.track === "guitar" || s.upper))
  )
    return 2;
  return Math.max(s.stLamps[i], s.phase === "st" ? 1 : 0);
}

type Trigger = keyof typeof conversion;
function sectionWeight({
  setting: actual,
  phase,
  upper,
}: Pick<GameState, "setting" | "phase" | "upper">) {
  const setting = standardSetting(bonusSetting(actual));
  if (phase !== "main" && phase !== "st") return 1;
  const row = upper && setting === 6 ? upperWeights : sectionWeights[setting];
  return row[phase];
}
export function isTrigger(role: string): role is Trigger {
  return Object.hasOwn(conversion, role);
}
export function chances(s: GameState, role: Trigger) {
  const { part, win, display } = conversion[role];
  const lv = level(s, part);
  // Gift lamps and the encore floor use the same threshold. A lit role
  // always starts a story, but only its winning interval grants a right.
  const enter = lv >= 1 ? 1 : display;
  const multiplier =
    s.phase === "intro"
      ? rocketStart[levelOf(s, "rocketStart")]
      : s.phase === "st"
        ? encoreBoost[levelOf(s, "encoreBoost")]
        : 1;
  const chance =
    win[lv] === 1
      ? 1
      : Math.min(enter, win[lv] * sectionWeight(s) * multiplier);
  return { part, chance, enter };
}

const triggers = Object.keys(conversion).filter(isTrigger);

// V entries never count as weak or intermediate colours. During a
// pending story, however, these same roles can turn a miss into a win.
export function storyRates(s: GameState) {
  let hit = 0;
  let miss = 0;
  let upgrade = triggerRates.middleCherry;
  for (const key of triggers) {
    const { chance, enter } = chances(s, key);
    const rate = triggerRates[key];
    upgrade += rate * chance;
    if (chance === 1) continue;
    hit += rate * chance;
    miss += rate * (enter - chance);
  }
  return { hit, miss, upgrade };
}
