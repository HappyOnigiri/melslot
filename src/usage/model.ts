export interface PlayDay {
  day: number;
  manual: number;
  auto: number;
  manualMs: number;
  autoMs: number;
  goals: number;
}

export interface PlayReport {
  player: string;
  prior: number;
  days: PlayDay[];
}

export function japanDay(now: number) {
  return Math.floor((now + 9 * 3600000) / 86400000);
}

export const goalNames = [
  "ボーナス",
  "ライブRUSH",
  "DUAL DRIVE",
  "グランドフィナーレ",
  "裏カジノ入場",
  "スキル全最大",
  "全景品交換",
  "全実績解除",
] as const;
