import { debugBuild } from "./build.ts";
import { newDaily } from "./daily-stage.ts";
import type { GameState, Snapshot } from "./engine/types.ts";
import { drawScenery } from "./scenery.ts";
import { progress, randomSeat } from "./skills/progress.ts";

export function loadFirstSeat(
  s: GameState,
  saves: { load(): Snapshot | null },
) {
  let saved: Snapshot | null = null;
  try {
    saved = saves.load();
    return saved;
  } finally {
    // A failed read still starts a new seat, but propagates to the warning
    // path so that startup does not overwrite the unreadable records.
    if (!saved) {
      if (!debugBuild) {
        progress(s);
        s.setting = randomSeat();
      }
      s.daily = newDaily();
      s.scenery = drawScenery(s.daily.place);
    }
  }
}
