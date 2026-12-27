import { debugEnabled } from "../build.ts";
import type { GameState, Setting } from "../engine/types.ts";

export const floors = [
  { name: "ラウンジ", rate: 100, art: "lounge" },
  { name: "ゴールド", rate: 500, art: "gold" },
  { name: "ブラック", rate: 2000, art: "black" },
] as const;
export const limit = 10000;
export const interval = 25;
export const settings = [1, 2, 3, 4, 5, 6] as const;
export interface History {
  games: number;
  cz: number;
  hits: number;
  at: number;
  high: number;
  low: number;
  graph: number[];
}
export interface Seat {
  setting: Setting;
  history: History;
  game?: GameState;
}
export interface Floor {
  day: number;
  debugGames?: number;
  seats: Seat[];
  reason?: "midnight" | "limit";
}
export interface Casino {
  floors: (Floor | null)[];
  // Net of retired cabinets only. The remaining balances come from each game's meters.
  retired: number;
  retiredGames?: number;
  inside?: number;
  seat?: number;
  normal?: GameState;
}

export function localDay(date = new Date()) {
  return (
    date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate()
  );
}

export function rateOf({ casino }: Pick<GameState, "casino">) {
  return casino?.normal ? floors[casino.inside!].rate : 1;
}

export function played(floor: Floor) {
  return seatGames(floor) + (debugEnabled ? (floor.debugGames ?? 0) : 0);
}

export function seatGames(floor: Floor) {
  return floor.seats.reduce(
    (total, seat) => total + (seat.game?.games ?? 0),
    0,
  );
}

// An already drawn win can still be behind a normal-looking scene.
export function pending(s?: GameState) {
  return (
    !!s &&
    ((s.mode !== "normal" && s.mode !== "cz") ||
      (s.mode === "cz" && !!s.run?.locked) ||
      !!s.judge ||
      !!s.pledge ||
      !!s.parody ||
      !!s.cherryStock)
  );
}

export function finished(s: GameState) {
  const c = s.casino;
  if (!c?.normal || s.spin || pending(s)) return false;
  const floor = c.floors[c.inside!]!;
  return !!floor.reason || played(floor) + s.games >= limit;
}

export function recordSeat(s: GameState) {
  const c = s.casino;
  if (!c?.normal) return;
  const seat = c.floors[c.inside!]!.seats[c.seat!];
  const h = seat.history;
  const net = s.totalOut - s.totalIn;
  const value = h.graph[Math.ceil(h.games / interval)] + net;
  if (s.games % interval === 0) h.graph.push(net);
  h.high = Math.max(h.high, value);
  h.low = Math.min(h.low, value);
}
