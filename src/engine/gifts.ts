import {
  giftPartWeights,
  fruit,
  strong,
  chance,
  replay,
  bell,
  redGifts,
  specialGiftRates,
  upperGift,
  doubleGift,
  specialWin,
  giftBox,
  accelerateRate,
} from "./parameters/gifts.ts";
import { levelOf } from "../skills/progress.ts";
import { bonusSetting } from "./settings.ts";
import { baseStLamps, stLampParts } from "./st-lamps.ts";
import { giftCount, giftLimit, livePointLimit } from "./live-points.ts";
import type { GameState, Gift, Points, Random, Role, StLamp } from "./types.ts";
import { level } from "./rush.ts";

export function resetGifts(s: GameState) {
  s.boxes = [];
  s.accel = 0;
  s.accelLeft = 0;
}
export function beginRewards(s: GameState) {
  resetGifts(s);
  s.stLamps = baseStLamps();
  s.doubleNext = false;
  switch (s.bonusType) {
    case "opening":
    case "bonus":
      s.accel = 1;
      break;
    case "blue":
      s.accel = 1;
      s.accelLeft = 5;
      break;
  }
}

function drawStLamp(s: GameState, rng: Random): StLamp {
  if (rng() < doubleGift) return { kind: "double" };
  const eligible = [...stLampParts.keys()].filter((part) => level(s, part) < 2);
  if (!eligible.length) return { kind: "double" };
  let roll =
    rng() * eligible.reduce((sum, part) => sum + giftPartWeights[part], 0);
  const part =
    eligible.find((p) => (roll -= giftPartWeights[p]) < 0) ?? eligible.at(-1)!;
  // Gifts award one step; applyStLamp upgrades a lamp that is already lit.
  return { kind: "lamp", part, level: 1 };
}
export function applyStLamp(s: GameState, stLamp: StLamp): StLamp {
  if (stLamp.kind === "double" || level(s, stLamp.part) === 2) {
    s.doubleNext = true;
    return { kind: "double" };
  }
  const lv = stLamp.level === 2 || level(s, stLamp.part) === 1 ? 2 : 1;
  s.stLamps[stLamp.part] = lv;
  return { ...stLamp, level: lv };
}

// Each row lists the inclusive lower bounds of payout tiers, in ascending
// order of the roll. All draws happen before a player can stop a reel.
type Table = readonly (readonly [number, number])[];
function pick(row: Table, r: number) {
  return row.findLast(([start]) => r >= start)![1];
}
export function gainFor(role: Role, speed: GameState["accel"], rng: Random) {
  if (role === "cherry" || role === "melon") return pick(fruit[speed], rng());
  if (role === "strong") return pick(strong[speed], rng());
  if (role === "chance") return pick(chance[speed], rng());
  if (role === "replay") return pick(replay[speed], speed ? rng() : 0);
  if (role === "bell") return speed ? pick(bell[speed], rng()) : bell[0][0][1];
  return 0;
}
export function giftTone(n: number) {
  return n === giftLimit ? "max" : redGifts.includes(n) ? "red" : "white";
}
function drawGift(s: GameState, n: number, rng: Random): Gift {
  const tone = giftTone(n);
  if (tone === "max") return { tone, reward: "max" };
  if (
    s.upper &&
    rng() <
      [specialGiftRates[bonusSetting(s.setting) - 1], ...upperGift][
        levelOf(s, "upperGift")
      ]
  )
    return { tone: "special", reward: rng() < specialWin ? "max" : null };

  return {
    tone,
    reward:
      tone === "red" || rng() < giftBox[levelOf(s, "giftBox")]
        ? drawStLamp(s, rng)
        : null,
  };
}
export function pointDraw(s: GameState, role: Role, rng: Random): Points {
  if (s.points >= livePointLimit || role === "middleCherry")
    return { gain: 0, gifts: [] };
  const gain = gainFor(role, s.accel, rng);
  const from = giftCount(s.points);
  const to = Math.min(giftLimit, giftCount(s.points + gain));
  const gifts = [];
  for (let n = from + 1; n <= to; n++) gifts.push(drawGift(s, n, rng));
  const accelerate = role === "chance" && s.accel < 2 && rng() < accelerateRate;
  return { gain, gifts, accelerate };
}
export function awardPoints(s: GameState, points: Points) {
  // Promote from the speed used for this draw, even on its last game.
  if (points.accelerate) {
    s.accel = s.accel ? 2 : 1;
    s.accelLeft = Math.max(s.accelLeft - 1, 3);
  } else if (s.accelLeft && !--s.accelLeft) {
    s.accel = s.bonusType === "bonus" || s.bonusType === "opening" ? 1 : 0;
  }
  if (s.points >= livePointLimit) return;
  s.points = Math.min(livePointLimit, s.points + points.gain);
  s.boxes.push(...points.gifts);
}
// Preview only opened chests. Actual ST lamps settle at the last payout.
export function previewStLamps(s: GameState, pending: number) {
  const preview = { ...s, stLamps: s.stLamps.slice() };
  for (const { reward } of s.boxes.slice(0, s.boxes.length - pending)) {
    if (reward && reward !== "max") applyStLamp(preview, reward);
  }
  return preview;
}

// Apply the settled gifts to the upcoming ST after the last payout.
export function openGifts(s: GameState) {
  s.accel = 0;
  s.accelLeft = 0;
  for (const box of s.boxes) {
    if (box.reward === "max") s.points = livePointLimit;
    else if (box.reward) box.reward = applyStLamp(s, box.reward);
  }
}
