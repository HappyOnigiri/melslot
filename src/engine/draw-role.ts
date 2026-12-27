import { triggerRates, bellRate, commonBellGames } from "./parameters/roles.ts";
export { triggerRates, bellRate } from "./parameters/roles.ts";
import { standardSetting } from "./settings.ts";
import type { Role, Setting } from "./types.ts";

export function commonBellShare(setting: Setting) {
  const games = commonBellGames[standardSetting(setting)];
  return 1 / (games * bellRate);
}

export function drawRole(r: number, middleMultiplier = 1): Role {
  if ((r -= triggerRates.middleCherry * middleMultiplier) < 0)
    return "middleCherry";
  if ((r -= triggerRates.strong) < 0) return "strong";
  if ((r -= triggerRates.cherry) < 0) return "cherry";
  if ((r -= triggerRates.melon) < 0) return "melon";
  if ((r -= triggerRates.chance) < 0) return "chance";
  if ((r -= triggerRates.replay) < 0) return "replay";
  return r < bellRate ? "bell" : "miss";
}
