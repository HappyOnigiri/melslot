import type { GameState, Random, Setting } from "./engine/types.ts";

export const premieres = {
  mel: { title: "める", art: "assets/premiere-mel", hint: "奇数設定示唆" },
  nagi: { title: "ナギ", art: "assets/premiere-nagi", hint: "偶数設定示唆" },
  studio: {
    title: "満員御礼",
    art: "assets/premiere-studio",
    hint: "高設定示唆・弱",
  },
  plush: {
    title: "特等席",
    art: "assets/premiere-plush",
    hint: "高設定示唆・中",
  },
  dream: {
    title: "夢の構図",
    art: "assets/premiere-dream",
    hint: "高設定示唆・強",
  },
} as const;
export type Premiere = keyof typeof premieres;
export const premiereIds = Object.keys(premieres).filter(isPremiere);
export function isPremiere(value: unknown): value is Premiere {
  return typeof value === "string" && Object.hasOwn(premieres, value);
}

export const curtains = {
  parade: {
    title: "一緒に帰ろう",
    art: "assets/live-parade",
    hint: "設定4以上確定",
  },
  toys: { title: "立場逆転", art: "assets/live-toys", hint: "設定5以上確定" },
  chalk: { title: "夢の共演", art: "assets/live-chalk", hint: "設定6確定" },
} as const;
export type Curtain = keyof typeof curtains;
export const curtainIds = Object.keys(curtains).filter(isCurtain);
export function isCurtain(value: unknown): value is Curtain {
  return typeof value === "string" && Object.hasOwn(curtains, value);
}

// The rate of each illustration per 1,000 ordinary LIVE JUDGE notices.
// Every row leaves 500 for the two solos, split 7:3 by parity.
const high = {
  1: { studio: 20, plush: 8, dream: 2 },
  2: { studio: 25, plush: 12, dream: 3 },
  3: { studio: 30, plush: 15, dream: 5 },
  4: { studio: 50, plush: 30, dream: 20 },
  5: { studio: 60, plush: 40, dream: 30 },
  6: { studio: 70, plush: 50, dream: 40 },
} as const;
const display: Random = () =>
  crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

export function bonusPicture(setting: Setting, rng: Random = display) {
  if (setting === 0 || setting === 7) return undefined;
  const roll = rng() * 1000;
  if (roll < 500) {
    const mel = setting % 2 === 1 ? 350 : 150;
    return roll < mel ? "mel" : "nagi";
  }
  const { studio, plush, dream } = high[setting];
  if (roll < 500 + studio) return "studio";
  if (roll < 500 + studio + plush) return "plush";
  if (roll < 500 + studio + plush + dream) return "dream";
  return undefined;
}

export function curtainPicture(setting: Setting, rng: Random = display) {
  if (setting < 4 || setting === 7) return undefined;
  const roll = rng();
  if (roll < 0.06) return "parade";
  if (setting >= 5 && roll < 0.09) return "toys";
  if (setting === 6 && roll < 0.12) return "chalk";
  return undefined;
}

type Picture = Premiere | Curtain | "bonus" | "end";
export interface PictureLog {
  counts: Partial<Record<Picture, number>>;
  recent: { id: Picture; g: number }[];
}
const pictures = ["bonus", ...premiereIds, "end", ...curtainIds] as const;
const recentLimit = 10;

export function recordPicture(s: GameState, id: Picture, g: number) {
  const log: PictureLog = (s.pictures ??= { counts: {}, recent: [] });
  log.counts[id] = (log.counts[id] ?? 0) + 1;
  log.recent.unshift({ id, g });
  if (log.recent.length > recentLimit) log.recent.pop();
}

// A middle cherry can still lead to DUAL DRIVE. Don't reveal the route.
const announced = (s: GameState) =>
  s.bonusNotice?.kind === "judge" && !s.scene?.pledge;

// Only the lever that publishes the card draws and counts its picture.
export function drawPremiere(s: GameState, forced?: Premiere | "none") {
  delete s.premiere;
  if (!announced(s)) return;
  const id = forced ?? bonusPicture(s.setting);
  if (id && id !== "none") s.premiere = id;
  recordPicture(s, s.premiere ?? "bonus", s.games + 1);
}

export function restorePremiere(s: GameState, saved: GameState) {
  if (announced(s) && isPremiere(saved.premiere)) s.premiere = saved.premiere;
  const log = saved.pictures;
  if (!log?.counts || !Array.isArray(log.recent)) return;
  const counts: PictureLog["counts"] = {};
  for (const id of pictures) {
    const n = log.counts[id];
    if (n && Number.isSafeInteger(n) && n > 0 && n <= s.games + 1)
      counts[id] = n;
  }
  const recent = log.recent
    .slice(0, recentLimit)
    .filter(
      (row) =>
        row &&
        pictures.includes(row.id) &&
        counts[row.id] &&
        Number.isSafeInteger(row.g) &&
        row.g > 0 &&
        row.g <= s.games + 1,
    )
    .map(({ id, g }) => ({ id, g }));
  s.pictures = { counts, recent };
}
