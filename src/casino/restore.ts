import { debugBuild } from "../build.ts";
import type { GameState } from "../engine/types.ts";
import { floorNet, net } from "./floors.ts";
import {
  floors,
  interval,
  limit,
  settings,
  type Casino,
  type Seat,
} from "./rules.ts";

function check(ok: unknown): asserts ok {
  if (!ok) throw Error("invalid casino");
}
const count = (n: number) => Number.isSafeInteger(n) && n >= 0;
type Restore = (saved: GameState, underground: boolean) => GameState;

function restoreSeat(
  raw: Seat,
  active: GameState | undefined,
  restore: Restore,
): Seat {
  const { setting, history: h } = raw;
  check(!active || raw.game === undefined);
  const game = raw.game === undefined ? undefined : restore(raw.game, true);
  check(!game?.spin);
  const cabinet = active ?? game;
  check(!cabinet || (cabinet.setting === setting && !cabinet.shrine));
  // The old auto fold button could create empty skill progress on a casino seat.
  if (cabinet?.skills) {
    const { levels, spent } = cabinet.skills;
    check(!Object.keys(levels).length && spent === 0);
    delete cabinet.skills;
  }
  const { games, hits, cz, at, graph, high, low } = h;
  check(
    count(games) &&
      games >= 2000 &&
      games <= 8000 &&
      [hits, cz, at].every((n) => count(n) && n <= games),
  );
  check(
    Array.isArray(graph) &&
      graph.length ===
        1 +
          Math.ceil(games / interval) +
          Math.floor((cabinet?.games ?? 0) / interval),
  );
  check(
    graph[0] === 0 &&
      graph.every(Number.isSafeInteger) &&
      count(high) &&
      count(-low),
  );
  return { setting, history: { games, hits, cz, at, graph, high, low }, game };
}

export function restoreCasino(
  s: GameState,
  raw: Casino,
  restore: Restore,
  allowDebug = debugBuild,
) {
  check(
    s.prizes?.owned.includes("ticket") &&
      raw &&
      Number.isSafeInteger(raw.retired),
  );
  const { inside, seat, retired } = raw;
  check(inside === undefined || (count(inside) && !!floors[inside]));
  check(Array.isArray(raw.floors) && raw.floors.length === floors.length);
  const normal =
    raw.normal === undefined ? undefined : restore(raw.normal, false);
  if (normal) {
    check(
      !normal.spin &&
        normal.prizes?.owned.includes("ticket") &&
        inside !== undefined &&
        seat !== undefined &&
        count(seat) &&
        raw.floors[inside]?.seats[seat],
    );
    normal.prizes = s.prizes;
  } else check(seat === undefined);
  let difference = BigInt(retired);
  const restored = raw.floors.map((floor, k) => {
    if (floor === null) return null;
    const { day, seats, reason } = floor;
    check(
      count(day) &&
        Array.isArray(seats) &&
        (reason === undefined || reason === "midnight" || reason === "limit"),
    );
    check(seats.length === settings.length || (!seats.length && reason));
    const row = seats.map((slot, i) =>
      restoreSeat(slot, k === inside && i === seat ? s : undefined, restore),
    );
    if (row.length)
      check(settings.every((n) => row.some((entry) => entry.setting === n)));
    difference += BigInt(floorNet(floor, k));
    const result = { day, seats: row, reason };
    if (allowDebug && floor.debugGames !== undefined) {
      check(count(floor.debugGames) && floor.debugGames < limit);
      return { ...result, debugGames: floor.debugGames };
    }
    return result;
  });
  if (normal) difference += BigInt(net(s)) * BigInt(floors[inside!].rate);
  s.casino = { inside, seat, normal, retired, floors: restored };
  if (raw.retiredGames !== undefined) {
    check(count(raw.retiredGames));
    s.casino.retiredGames = raw.retiredGames;
  }
  return difference;
}
