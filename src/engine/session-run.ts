import {
  rates,
  lockRate,
  openingFloor,
  festivalBoost,
  sectionBonus,
} from "./parameters/session.ts";
import { driveRate, levelOf } from "../skills/progress.ts";
import { debugEnabled } from "../build.ts";
import { bonusSetting } from "./settings.ts";
import { activeCeiling } from "./ceiling.ts";
import { rareRole } from "./rules.ts";
import type { CZPreset } from "./session-cz.ts";
import type { GameState, Outcome, Random, Role, Verdict } from "./types.ts";

export const sections = ["ドラム", "ギター", "掛け合い", "ユニゾン"] as const;
export const festivalSections = [
  "和太鼓",
  "三味線",
  "掛け合い",
  "合奏",
] as const;
export function sessionEntry(v: Verdict | null | undefined) {
  return (
    !!v?.won && (v.kind === "extra" || v.kind === "cz" || v.kind === "high")
  );
}

export interface SessionRun {
  part: number;
  clear: boolean;
  locked: boolean;
  drive: boolean;
}

export function sectionRate(
  setting: GameState["setting"],
  kind: keyof typeof rates,
) {
  return kind === "extra"
    ? rates.extra[bonusSetting(setting) - 1]
    : rates[kind][setting];
}

/** Takes the role as the draws see it. Only a common bell arrives as a bell. */
export function drawSection(
  s: GameState,
  role: Role,
  rng: Random,
  preset?: CZPreset,
): Outcome {
  const prev = s.run;
  const last = sections.length - 1;
  const forced = preset?.result;
  const part =
    forced === "now"
      ? last
      : (preset?.part ??
        (prev ? Math.min(last, prev.part + Number(prev.clear)) : 0));
  const run: SessionRun = {
    part,
    clear: false,
    locked: prev?.locked ?? false,
    drive: prev?.drive ?? false,
  };
  s.run = run;
  const festival = s.mode === "extra";
  if (!festival && s.since + 1 >= activeCeiling(s)) {
    run.clear = true;
    return s.setting === 0 || run.drive ? "legend" : "pass";
  }
  if (forced === "miss") return "";
  if (forced === "now") {
    run.clear = true;
    return "pass";
  }
  // A natural extension or a guarantee earned from a rare role takes priority.
  // Once the shrine intervenes, clear one part per lever through the unison.
  if (
    !festival &&
    !s.left &&
    s.shrine?.step === "blessed" &&
    (s.shrine.rescuing || (role === "miss" && !run.locked))
  ) {
    s.shrine.rescuing = true;
    run.clear = true;
    return part === last ? "judge" : "";
  }
  const middle = role === "middleCherry";
  const rare = middle || rareRole(role);
  if ((festival || s.setting !== 0) && rare) {
    if (middle && (festival || rng() < driveRate(s, true))) run.drive = true;
    if (middle || role === "strong" || rng() < lockRate) run.locked = true;
  }
  const raw =
    sectionRate(s.setting, festival ? "extra" : s.high ? "high" : "cz") +
    (role === "bell" || role === "replay" ? sectionBonus : 0);
  const floor = prev ? 0 : openingFloor[levelOf(s, "openingBreak")];
  const extra = festival ? festivalBoost[levelOf(s, "festivalBoost")] : 0;
  const chance = Math.min(1, Math.max(raw + extra, floor));
  run.clear =
    floor === 1 ||
    run.locked ||
    rare ||
    ((s.left > 0 || role !== "miss") && rng() < chance);
  if (part !== last) return "";
  if (!festival && s.setting === 0) run.clear = false;
  return run.clear ? (run.drive ? "legend" : "pass") : "";
}

// Older debug saves could start a colored practice mark before the first
// section. This particular spin leaves the session on settlement.
function departingForPractice(s: GameState) {
  const spin = s.spin;
  const cue = spin?.cue;
  const course = cue?.course;
  return (
    debugEnabled &&
    s.left === 8 &&
    spin?.forced &&
    spin.role === "miss" &&
    spin.event === "prelude" &&
    !spin.verdict &&
    !spin.sessionOrigin &&
    !spin.nav &&
    !s.cue &&
    cue?.track === "duo" &&
    cue.prize === "cz" &&
    cue.left === 7 &&
    course?.target === 8 &&
    course.route === "short" &&
    course.marks.length === 1 &&
    [1, 2, 3].includes(course.marks[0])
  );
}

export function restoreRun(s: GameState, saved: GameState) {
  const r = saved.run;
  if (!r) {
    if (
      (s.mode === "extra" || s.mode === "cz") &&
      s.spin &&
      !s.spin.idle &&
      !sessionEntry(s.spin.verdict) &&
      !departingForPractice(s)
    ) {
      throw Error("missing session progress");
    }
    return;
  }
  if (
    !Number.isInteger(r.part) ||
    r.part < 0 ||
    r.part >= sections.length ||
    typeof r.clear !== "boolean" ||
    typeof r.locked !== "boolean" ||
    typeof r.drive !== "boolean" ||
    (r.drive && !r.locked)
  )
    throw Error("invalid session progress");
  s.run = { part: r.part, clear: r.clear, locked: r.locked, drive: r.drive };
}
