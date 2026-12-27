// The wind and climb share a loop. Each stop advances the other two
// sheets to a pose it can hold for as long as the finger stays down.
import type { World } from "./world.ts";
import { clamp, mix, smooth } from "./motion.ts";

export type Point = { x: number; y: number };
export type Beat = {
  at: number;
  step: number;
  value: number;
  x: number;
  y: number;
};
export type Cue = {
  phase: number;
  pressed: number;
  jump: number;
  rise: number;
  hits: Beat[];
  pattern: number;
  extra: boolean;
};

const keys = {
  wind: [0, 4, 6, 10, 12, 16, 18, 22, 70, 74, 78, 82, 84, 88, 92, 95],
  beat: [
    0, 3, 7, 10, 12, 16, 20, 24, 28, 32, 35, 38, 40, 42, 46, 49, 51, 53, 56, 58,
  ],
  jump: [
    60, 64, 68, 72, 76, 78, 81, 84, 86, 88, 90, 92, 94, 96, 98, 101, 104, 108,
    112, 116,
  ],
};
type Sheet = keyof typeof keys;
type Pose = [Sheet, number];
const resting: Pose[] = [
  ["wind", 95],
  ["beat", 0],
  ["jump", 116],
];
function frame(clip: Sheet, n: number) {
  const times = keys[clip];
  const i = times.findIndex((t) => t >= n);
  if (i < 0) return times.length - 1;
  return i > 0 && n - times[i - 1] <= times[i] - n ? i - 1 : i;
}

export function createRiders(world: World, cue: Cue) {
  let started = world.time,
    lastTime = world.time,
    cursor = 0;
  let lastPose: Pose | undefined;
  let landing: { n: number; rate: number } | undefined;
  function reset(stops: number, lever: boolean) {
    started = lastTime = world.time;
    cursor = stops === 1 ? 38 : stops === 2 ? 58 : 0;
    landing = undefined;
    // Even if the next lever skips the sky, finish the visible jump.
    if (lever && lastPose?.[0] === "jump") {
      const n = lastPose[1];
      landing = { n, rate: Math.max(45, (119 - n) / 0.54) };
    }
    lastPose = undefined;
  }
  function pose(): Pose {
    const { phase, pressed, jump, rise } = cue;
    const t = world.time;
    const dt = clamp(t - lastTime, 0, 0.12);
    lastTime = t;
    const age = t - pressed;
    const elapsed = t - jump;
    if (landing) {
      // A quick stop speeds up the remaining landing before the new beat.
      landing.n += dt * (phase ? 360 : landing.rate);
      if (landing.n < 119) return ["jump", Math.round(landing.n)];
      landing = undefined;
    }
    if (phase === 0 || elapsed > 1.05) {
      const f = phase === 0 ? t - started : elapsed - 1.05;
      const during = rise > 0 && t - rise < 2.95;
      // A separate hair and jacket loop for the climb, with the drummer cheering on the way to the moon.
      if (during && f < 1.58) {
        const u = clamp(f / 1.58);
        return ["wind", Math.round(21 * Math.sin(u * Math.PI))];
      }
      const q =
        ((rise > 0 && phase === 3 ? Math.max(0, f - 1.58) : f) * 0.92) % 2;
      const index = Math.round(95 - 25 * (1 - Math.abs(q - 1)));
      return ["wind", index];
    }
    let aim = 0;
    if (phase === 1)
      aim =
        age < 0.22
          ? mix(0, 13, age / 0.22)
          : age < 0.71
            ? mix(13, 37, (age - 0.22) / 0.49)
            : 38 + Math.sin((age - 0.71) * 5) * 2;
    if (phase === 2)
      aim =
        age < 0.22
          ? mix(40, 49, age / 0.22)
          : age < 0.43
            ? mix(49, 56, (age - 0.22) / 0.21)
            : 58 + Math.sin((age - 0.43) * 4.5) * 2;
    if (phase === 3) {
      if (elapsed < 0)
        aim =
          age < 0.23
            ? mix(62, 75, smooth(age / 0.23))
            : 76 + Math.sin((age - 0.23) * 6.4) * 3;
      else if (elapsed < 0.09) aim = mix(79, 86, elapsed / 0.09);
      else if (elapsed < 0.44) aim = mix(86, 98, (elapsed - 0.09) / 0.35);
      else aim = mix(98, 119, (elapsed - 0.44) / 0.61);
    }
    // Shorten the wind-up on very fast stops. The third strike always releases the knees.
    const rate = phase < 3 ? 142 : elapsed < 0 ? 280 : 360;
    cursor += clamp(aim - cursor, -dt * rate, dt * rate);
    return [cursor < 60 ? "beat" : "jump", Math.round(cursor)];
  }
  return {
    reset,
    picture() {
      // Each sheet has a resting pose. Keep the guitar even if the wind
      // sheet itself is missing.
      const wanted = world.calm ? resting[0] : pose();
      lastPose = world.art.get(wanted[0])
        ? wanted
        : resting.find(([name]) => world.art.get(name));
      if (!lastPose) return undefined;
      const [clip, n] = lastPose;
      const sheet = world.art.get(clip)!;
      const cols = clip === "wind" ? 4 : 5;
      const index = frame(clip, n);
      // Each cel has a 2px gutter. The guitar pivot is the centre of
      // the original 912 x 720 crop, identical in all three sheets.
      return world.painter.cell(
        sheet.texture,
        2 + (index % cols) * 688,
        2 + Math.floor(index / cols) * 544,
        684,
        540,
      );
    },
  };
}
