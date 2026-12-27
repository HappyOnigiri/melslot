import type { GameState, Verdict } from "../engine/types.ts";
import { inPractice, practiceDisplay } from "../engine/practice.ts";
import { screenPlace } from "../story.ts";
import { livePointLimit } from "../engine/live-points.ts";
import { storyFrame } from "../st-story.ts";
import { talkPhotos, premiumPhotos } from "./scenes.ts";
import { unlocked } from "./progress.ts";
import { lastTurn } from "../engine/parody.ts";

const places = {
  night: 21,
  arcade: 22,
  duo: 23,
  walk: 24,
  diner: 25,
  instruments: 26,
  records: 27,
  store: 28,
  river: 29,
  outing: 30,
  "night-park": 31,
  "training-room": 32,
};
const songs = { drum: 34, guitar: 35, duo: 36 };
const success = { drum: 47, guitar: 48, duo: 49 };
const sessions = { cz: 9, high: 50, extra: 51 };
const bonuses = { bonus: 44, double: 12, blue: 13, opening: 38, legend: 14 };

// Only the accepted lever can publish the previous game's result. The new
// spin's event, including a reserved skill, is never evidence of arrival.
export function arrivals(s: GameState) {
  const win = s.spin?.verdict;
  const ids: number[] = [];
  if (win && !win.won) return ids;
  if (win?.won) {
    if (win.session) ids.push(sessions[win.session.kind]);
    const cue = s.scene?.cue;
    if (
      (win.kind === "cz" || win.kind === "high") &&
      cue?.left === 1 &&
      !inPractice(cue)
    )
      ids.push(success[cue.track]);
    if (
      win.kind === "judge" ||
      win.kind === "legend" ||
      win.kind === "upper" ||
      win.kind === "opening"
    )
      return ids;
  }
  if (s.judge) return ids;
  switch (s.mode) {
    case "normal": {
      if (s.parody) break;
      const cue = practiceDisplay(s);
      if (!cue) ids.push(places[screenPlace(s)]);
      else if (inPractice(cue)) ids.push(cue.course?.target === 16 ? 33 : 6);
      else ids.push(songs[cue.track]);
      break;
    }
    case "cz":
      ids.push(s.high ? 37 : 8);
      break;
    case "extra":
      ids.push(10);
      break;
    case "rush":
      if (s.phase === "st") ids.push(43);
      if (s.phase === "intro" && !s.upper) ids.push(11);
      if (s.phase === "main")
        ids.push(
          s.upper ? 52 : 11,
          (s.upper ? 41 : 39) + Number(s.track === "guitar"),
        );
      break;
    case "bonus":
      if (s.bonusType) ids.push(bonuses[s.bonusType]);
      break;
    case "legend":
      ids.push(14);
      break;
    case "finale":
      ids.push(15);
      break;
  }
  return ids;
}

// Read the end of a flight before start() clears the result. A false ending
// still has a live climb, or a live blue amount, and cannot qualify.
export function amountGoal(s: GameState) {
  if (s.amountResult && s.amountResult.value >= 500) return 53;
  if (s.mode === "bonus" && s.legend?.climb && s.legend.total >= 1500)
    return 54;
  return undefined;
}
export function judgeGoals(s: GameState, manual: boolean) {
  if (s.judge?.kind) return [bonuses[s.judge.kind]];
  if (s.mode !== "legend") return [];
  const repeat = s.album?.repeat;
  if (s.album) delete s.album.repeat;
  return manual && repeat ? [14, 94] : [14];
}
export function stampShown(result: Verdict | null) {
  return result?.kind === "song" && !result.won && !!result.stamp;
}

// The same scene IDs select a pause before animation and qualify for a
// photo after the player's third stop. A pause alone cannot add a photo.
export function spinScenes(s: GameState) {
  const ids: number[] = [];
  const spin = s.spin;
  if (!spin || spin.idle || s.parody) return ids;
  const talk = spin.boostTalk ?? spin.talk?.id;
  const id = talk && talkPhotos.get(talk);
  if (id) ids.push(id);
  const frame = storyFrame(s, false);
  if (frame?.step === "final" && frame.move)
    ids.push(72 + (frame.move - 1) * 2);
  if (frame?.step === "win" && spin.verdict?.move)
    ids.push(73 + (spin.verdict.move - 1) * 2);
  if (spin.albumStamp) ids.push(90);
  const points = spin.stocked ? undefined : spin.points;
  if (points?.gifts.some((g) => g.tone === "special" && g.reward === "max"))
    ids.push(91);
  if (
    points?.accelerate &&
    s.accel === 1 &&
    s.points + points.gain < livePointLimit
  )
    ids.push(92);
  if (
    s.mode === "bonus" &&
    s.bonusType === "legend" &&
    spin.role === "strong" &&
    spin.value === 300
  )
    ids.push(93);
  return ids;
}
export function pauseForPhoto(s: GameState) {
  if (s.skills?.autoAlbumOff) return false;
  if (s.judge?.step === "ready" && s.judge.drive && s.album?.repeat)
    return !unlocked(s, 94);
  if (s.parody?.turn === 1 && !unlocked(s, premiumPhotos[s.parody.id]))
    return true;
  return spinScenes(s).some((id) => !unlocked(s, id));
}
export function finalPhoto(s: GameState) {
  return s.parody && lastTurn(s.parody)
    ? premiumPhotos[s.parody.id]
    : undefined;
}
