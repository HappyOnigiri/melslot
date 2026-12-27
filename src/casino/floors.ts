import { initial, start, stop } from "../engine/game.ts";
import { openJudge, decideJudge } from "../engine/live-judge.ts";
import { wager } from "../engine/medals.ts";
import type { GameState } from "../engine/types.ts";
import {
  floors,
  interval,
  limit,
  localDay,
  pending,
  played,
  seatGames,
  settings,
  type Casino,
  type Floor,
  type Seat,
  type History,
} from "./rules.ts";

export const minimum = (k: number) => wager * floors[k].rate * 500;

export function unlock(s: GameState) {
  if (!s.prizes?.owned.includes("ticket")) return undefined;
  return (s.casino ??= { floors: floors.map(() => null), retired: 0 });
}

export function admit(s: GameState, k: number) {
  const c = s.casino;
  if (
    !c ||
    c.inside !== undefined ||
    s.spin ||
    !floors[k] ||
    s.coins < minimum(k)
  )
    return false;
  c.inside = k;
  return true;
}

// Only the public history crosses the boundary. Simulate in short slices
// so even a slower phone can still dismiss the floor while it is being set up.
export async function prepareFloor(stillOpen: () => boolean) {
  const bag = [...settings];
  const seats: Seat[] = [];
  let deadline = performance.now() + 10;
  while (bag.length) {
    const setting = bag.splice(Math.floor(Math.random() * bag.length), 1)[0];
    const games = 2000 + Math.floor(Math.random() * 6001);
    const s = initial();
    s.setting = setting;
    s.coins = games * wager;
    let high = 0,
      low = 0;
    const graph = [0];
    for (let i = 1; i <= games; i++) {
      openJudge(s);
      if (s.judge?.step === "ready") decideJudge(s, Math.random);
      if (!start(s) || !s.spin) throw Error("history spin failed");
      for (const reel of s.spin.nav ?? [0, 1, 2]) stop(s, reel);
      const value = net(s);
      if (i % interval === 0 || i === games) graph.push(value);
      high = Math.max(high, value);
      low = Math.min(low, value);
      if (i % 64 === 0 && performance.now() >= deadline) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (!stillOpen()) return undefined;
        deadline = performance.now() + 10;
      }
    }
    const { cz, hits, at } = s;
    seats.push({ setting, history: { games, cz, hits, at, high, low, graph } });
  }
  return { day: localDay(), seats };
}

export function net(s: GameState) {
  return s.totalOut - s.totalIn;
}

// Reference history and real play each have a sample at their own right edge.
export function stats({ history: h, game }: Seat): History {
  if (!game?.games) return h;
  // Show the same counters as the cabinet until the next lever reveals a win.
  const counts = game.scene?.readout ?? game;
  const cut = Math.ceil(h.games / interval) + 1;
  const graph = h.graph.slice(0, cut);
  const offset = graph.at(-1)!;
  graph.push(...h.graph.slice(cut).map((n) => offset + n));
  if (game.games % interval) graph.push(offset + net(game));
  return {
    games: h.games + game.games,
    cz: h.cz + counts.cz,
    hits: h.hits + counts.hits,
    at: h.at + counts.at,
    high: h.high,
    low: h.low,
    graph,
  };
}

export function checkFloor(c: Casino, k: number, day = localDay()) {
  const f = c.floors[k];
  if (!f || !f.seats.length || (c.normal && c.inside === k)) return false;
  const reason =
    f.reason ??
    (played(f) >= limit ? "limit" : day > f.day ? "midnight" : undefined);
  if (!reason) return false;
  const changed = !f.reason;
  f.reason = reason;
  if (f.seats.some((seat) => pending(seat.game))) return changed;
  c.retired += floorNet(f, k);
  c.retiredGames = (c.retiredGames ?? 0) + seatGames(f);
  f.seats = [];
  return true;
}
export function floorNet(f: Floor, k: number) {
  return f.seats.reduce(
    (n, seat) => n + (seat.game ? net(seat.game) * floors[k].rate : 0),
    0,
  );
}

function shared(from: GameState, to: GameState) {
  to.coins = from.coins;
  to.loan = from.loan;
  to.prizes = from.prizes;
  to.vibrate = from.vibrate;
  if (from.album) {
    const { unlocked, unread } = from.album;
    to.album = { ...to.album, unlocked, unread };
  }
}

// A machine exists in exactly one place: the active cabinet or a parked slot.
// Only the active cabinet owns the casino tree, so there is no save cycle.
export function sit(s: GameState, i: number) {
  const c = s.casino;
  if (!c || c.normal || c.inside === undefined || s.spin) return undefined;
  const f = c.floors[c.inside];
  const slot = f?.seats[i];
  if (
    !f ||
    !slot ||
    checkFloor(c, c.inside) ||
    (f.reason && !pending(slot.game))
  )
    return undefined;
  const next = slot.game ?? initial();
  next.setting = slot.setting;
  delete slot.game;
  delete s.casino;
  c.normal = s;
  c.seat = i;
  shared(s, next);
  next.casino = c;
  return next;
}

export function leave(s: GameState) {
  const c = s.casino;
  if (!c?.normal || s.spin) return undefined;
  const k = c.inside!;
  const f = c.floors[k]!;
  const normal = c.normal;
  // A wager awaiting the lever must not disappear when the row is retired.
  if (s.bet) {
    s.coins += wager * floors[k].rate;
    s.totalIn -= wager;
    s.bet = s.resultBet = false;
  }
  shared(s, normal);
  delete s.casino;
  delete s.prizes;
  f.seats[c.seat!].game = s;
  delete c.normal;
  delete c.seat;
  normal.casino = c;
  checkFloor(c, k);
  return normal;
}
