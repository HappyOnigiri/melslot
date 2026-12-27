import type { GameState } from "../engine/types.ts";
import { bands } from "./lines.ts";

export interface ShareVoice {
  band: number;
  // Last entry in each list is the line most recently selected in that band.
  used: number[][];
}

export function restoreVoice(home: GameState, value: ShareVoice | undefined) {
  if (!value) return;
  const { band, used } = value;
  if (
    !Number.isInteger(band) ||
    !bands[band] ||
    !Array.isArray(used) ||
    used.length !== bands.length ||
    !bands.every(({ lines }, i) => {
      const ids = used[i];
      return (
        Array.isArray(ids) &&
        ids.length <= lines.length &&
        ids.every((id) => Number.isInteger(id) && lines[id]) &&
        new Set(ids).size === ids.length
      );
    }) ||
    !used[band].length
  )
    return;
  home.shareVoice = { band, used: used.map((ids) => ids.slice()) };
}

// Draw independently of the game lottery. A transition that also changes
// the balance band consumes only one line in the destination band.
export function shareLine(s: GameState, net: number, ended = false) {
  const home = s.casino?.normal ?? s;
  const band = bands.findIndex((b) => net >= b.min);
  const lines = bands[band].lines;
  const voice = (home.shareVoice ??= { band, used: bands.map(() => []) });
  const ids = voice.used[band];
  const previous = ids.at(-1);
  if (!ended && voice.band === band && previous !== undefined)
    return lines[previous];
  if (ids.length === lines.length) ids.length = 0;
  const choices = lines
    .map((_, i) => i)
    .filter((i) => i !== previous && !ids.includes(i));
  const random = crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
  const next = choices[Math.floor(random * choices.length)];
  ids.push(next);
  voice.band = band;
  return lines[next];
}
