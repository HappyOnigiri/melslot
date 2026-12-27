import {
  normalRates,
  fourthCeilingRate,
  fruitBoost,
  checkpointCardRate,
  ceilingLead,
  chanceBoostSkills,
  superSessionSkills,
} from "./parameters/normal.ts";
import { current, levelOf } from "../skills/progress.ts";
import { standardSetting, settingZeroNormalScale } from "./settings.ts";
import { activeCeiling, ceilings } from "./ceiling.ts";
import type { Random, Setting, Cue, Spin, GameState } from "./types.ts";
import { parkDraw, settlePark, type ParkPreset } from "./park.ts";
import {
  boostCheckpointRates,
  boostDuration,
  nextBoostPhase,
  settleBoost,
} from "./boost.ts";
export { boostDuration };
import {
  practiceEntry,
  advanceCue,
  inPractice,
  highRoll,
  practiceCheckpointGame,
} from "./practice.ts";
import { countStamp, drawFullStamp, stampCapacity } from "./stamp.ts";
import { pledgeGames } from "./pledge.ts";
import { rareRole } from "./rules.ts";
export function nextCeiling(setting: Setting, r: number) {
  const [a, b, c] = normalRates[standardSetting(setting)].shorter;
  if ((r -= a) < 0) return ceilings[0];
  if ((r -= b) < 0) return ceilings[1];
  if ((r -= c) < 0) return ceilings[2];
  return r < fourthCeilingRate ? ceilings[3] : ceilings[4];
}
// Whether the next lever begins an omen. The last of its games is the one that
// reaches the ceiling, so the ceiling itself never moves.
export function direct(s: GameState, spin: Spin, rng: Random) {
  return (
    s.since + 1 >= activeCeiling(s) - pledgeGames ||
    (s.setting !== 0 &&
      rareRole(spin.role) &&
      rng() < 1 / normalRates[standardSetting(s.setting)].direct)
  );
}
export function checkpointRate(setting: Setting, game: number) {
  const scheduled = boostCheckpointRates[game];
  const rate =
    scheduled === "setting"
      ? normalRates[standardSetting(setting)].boost151
      : scheduled;
  return (rate ?? 0) * (setting === 0 ? settingZeroNormalScale : 1);
}
export function roleBoostRate(
  setting: Setting,
  role: Spin["role"],
  invitation = 0,
) {
  const rate =
    role === "strong"
      ? 1
      : role === "chance"
        ? invitation
          ? chanceBoostSkills[invitation - 1]
          : normalRates[standardSetting(setting)].chanceBoost
        : role === "cherry" || role === "melon"
          ? fruitBoost[invitation]
          : 0;
  return rate * (setting === 0 ? settingZeroNormalScale : 1);
}
function stageChange(s: GameState, spin: Spin, rng: Random, reserved: boolean) {
  spin.boostView = nextBoostPhase(s);
  if (s.boost || s.cue || reserved) return;
  const checkpoint = checkpointRate(s.setting, s.since + 1);
  const rare = roleBoostRate(
    s.setting,
    spin.role,
    levelOf(s, "trainingInvite"),
  );
  if (!checkpoint && !rare) return;
  if (spin.boostView !== "second") spin.boostView = "first";
  if ((checkpoint && rng() < checkpoint) || (rare && rng() < rare)) {
    spin.boost = boostDuration(rng());
  }
}
export function normalDraw(
  s: GameState,
  spin: Spin,
  rng: Random,
  preset?: ParkPreset,
  skipParkGate = false,
) {
  const { role } = spin;
  const g = s.since + 1;
  const level = levelOf(s, "superSession");
  const high = level
    ? superSessionSkills[level - 1]
    : normalRates[standardSetting(s.setting)].high;
  const nearCeiling = !s.cue && activeCeiling(s) - g === ceilingLead;
  if (
    !s.cue &&
    (!nearCeiling || s.shrine?.step === "blessed") &&
    parkDraw(s, spin, rng, { high }, preset, skipParkGate)
  )
    return;
  // 進行中は別の規定Gと重なっても再抽選しない。レア役と
  // 既に貯めたスタンプの追加抽選だけを前兆の上書きに使う。
  const atBeat = !s.cue && g === practiceCheckpointGame;
  let stamps = countStamp(s.stamps, role);
  const full = stamps === stampCapacity;
  stageChange(s, spin, rng, atBeat || nearCeiling || full);
  // 前兆中はマスの色で抽選する。突入時に当選を決めるのは強セッション目だけ。
  const rare =
    !s.cue && (s.boost || spin.boost) ? highRoll(role, rng, s.setting) : null;
  const win = rare === true;
  let result: Cue["prize"] = win ? (rng() < high ? "high" : "cz") : "";
  if (full) {
    if (drawFullStamp(s.setting, rng)) result = result ? "high" : "cz";
    stamps = null;
  }
  if (s.cue) {
    advanceCue(s.cue, spin, result, rng, high);
    if (!spin.cue && !spin.event && stamps === null) {
      const threshold = current(s, "perfectAttendance")?.misses;
      if (
        s.cue.card ||
        (threshold &&
          s.stamps === null &&
          (s.skills?.misses ?? 0) + 1 >= threshold)
      )
        stamps = 0;
    }
  } else if (rare !== null || atBeat || nearCeiling || full) {
    const card = atBeat && stamps === null && rng() < checkpointCardRate;
    spin.cue = practiceEntry(result, card, rng, levelOf(s, "extraPractice"));
  }
  spin.stamps = stamps;
}
export function settleNormal(s: GameState, spin: Spin) {
  settleBoost(s, spin);
  const prev = s.cue;
  const hadCard = s.stamps !== null;
  s.cue = settlePark(s, spin);
  if (spin.stamps !== undefined) s.stamps = spin.stamps;
  if (s.cue && !inPractice(s.cue) && (!prev || inPractice(prev))) {
    s.lastClip = s.cue.track;
  } else if (prev && !s.cue && !spin.event) {
    if (
      !hadCard &&
      s.stamps === null &&
      s.skills &&
      levelOf(s, "perfectAttendance")
    )
      s.skills.misses++;
    s.message =
      !hadCard && s.stamps === 0 ? "もう一歩…　スタンプ開始！" : "もう一歩…";
  }
  if (!spin.event && s.returning && !s.cue && !s.park?.left && s.since >= 101)
    s.returning = false;
}
