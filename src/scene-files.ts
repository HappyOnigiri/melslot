import { nextParody, type ParodyId } from "./engine/parody.ts";
import { curtains, curtainIds, premieres, premiereIds } from "./premiere.ts";
import { latest } from "./engine/results.ts";
import { inPractice, practiceDisplay } from "./engine/practice.ts";
import { approachingShrine } from "./engine/shrine.ts";
import type { GameState } from "./engine/types.ts";
import library from "./parody/library.json" with { type: "json" };
import { planScenes, type SceneFiles } from "./scene-loading.ts";

export const shrineFiles = {
  pictures: { house: "assets/shrine.webp", mel: "assets/shrine-miko.webp" },
};
export const practiceFiles = {
  drum: { pictures: { hands: "assets/practice-hands.webp" } },
  guitar: { pictures: { hands: "assets/frets-hands.webp" } },
};
export const climbFiles = {
  bitmap: true,
  pictures: {
    wind: "assets/climb-wind.webp",
    jewels: "assets/climb-jewels.webp",
    beat: "assets/climb-beat.webp",
    jump: "assets/climb-jump.webp",
  },
};
const parodyFonts = ["KitDela", "KitDot", "KitRock"];
export function parodyFiles(id: ParodyId) {
  return {
    pictures: library[id].img,
    bitmap: true,
    fonts: parodyFonts,
    audio: "audio/" + id + ".parody",
  };
}

// Every ST warms the same candidates, irrespective of the setting or draw.
export const premiereFiles = {
  pictures: Object.fromEntries(
    premiereIds.map((id) => [id, premieres[id].art + ".webp"]),
  ),
};
export const curtainFiles = {
  pictures: Object.fromEntries(
    curtainIds.map((id) => [id, curtains[id].art + ".webp"]),
  ),
};

// Add a selector in priority order. Use the same descriptors for rendering.
const selectors: ((s: GameState) => SceneFiles | undefined)[] = [
  (s) => (s.legend?.climb ? climbFiles : undefined),
  (s) => (approachingShrine(s) ? shrineFiles : undefined),
  (s) => {
    const id = nextParody(s);
    return id && parodyFiles(id);
  },
  // MAX BET needs its picture immediately. The bonus has the length of
  // the light guide to finish a load. Keep the closing pictures first.
  (s) =>
    !s.parody &&
    (s.mode === "rush" ||
      s.mode === "extra" ||
      s.verdict?.kind === "extra" ||
      s.resultNotice?.kind === "extra" ||
      latest(s))
      ? curtainFiles
      : undefined,
  (s) => (!s.parody && s.mode === "rush" ? premiereFiles : undefined),
  (s) => {
    const cue = practiceDisplay(s);
    if (!s.parody && cue && inPractice(cue))
      return practiceFiles[cue.course?.previous ? "guitar" : "drum"];
    return undefined;
  },
];

export function upcoming(s: GameState) {
  return selectors
    .map((select) => select(s))
    .filter((files) => files !== undefined);
}

let previous: SceneFiles[] = [];
let previousSound = false;
export function anticipate(s: GameState, audible: boolean) {
  if (globalThis.melslotFiles) return;
  const scenes = upcoming(s);
  if (
    previousSound === audible &&
    scenes.length === previous.length &&
    scenes.every(
      ({ pictures, audio, fonts }, i) =>
        pictures === previous[i].pictures &&
        audio === previous[i].audio &&
        fonts === previous[i].fonts,
    )
  )
    return;
  previous = scenes;
  previousSound = audible;
  planScenes(scenes, audible);
}
