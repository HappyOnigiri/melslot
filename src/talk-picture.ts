import type { DailyStage } from "./daily-stage.ts";
import { isOutingArt, pictures, type OutingArt } from "./outing.ts";
import type { Talk } from "./talk-script.ts";
import { talkArt } from "./talks.ts";

// The pictures of these shared conversations show the two in their jerseys.
const jerseys = new Set(["invite", "key"]);

// The view can be waiting for a picture that the saved sequence has already
// selected. Keep this presentation detail out of the save and the game draw.
const displayed = new WeakMap<DailyStage, () => OutingArt>();

export function showTalkPicture(stage: DailyStage, shown: () => OutingArt) {
  displayed.set(stage, shown);
}

// A place keeps its picture for the whole conversation, so the picture on
// screen at the lever decides which words make sense. See docs/talks.md.
export function suits(talk: Talk, stage: DailyStage) {
  const { place, outing } = stage;
  // The two wear their own clothes on a holiday.
  if (jerseys.has(talk.pool))
    return place !== "outing" || !talkArt(talk).length;
  if (!talk.pictures) return true;
  const selected = outing?.art ?? pictures[place][0][0];
  // A reload shows the selected picture directly, even during a conversation.
  return (
    talk.pictures.includes(selected) &&
    talk.pictures.includes(displayed.get(stage)?.() ?? selected)
  );
}

// The first picture of the place that the conversation was written for.
export function talkPicture(talk: Talk, place: DailyStage["place"]) {
  for (const art of talk.pictures ?? [])
    if (isOutingArt(art, place)) return art;
  return undefined;
}
