import { admit, checkFloor, minimum, unlock } from "../casino/floors.ts";
import { floors, limit, localDay, played } from "../casino/rules.ts";
import type { GameState } from "../engine/types.ts";
import { prizes, prizeById, type PrizeId } from "../prizes/catalog.ts";
import { shelfSize, type Collection } from "../prizes/collection.ts";

export const ticket = prizeById("ticket")!;
export const arrival = prizes.indexOf(ticket) + 1 - shelfSize;
export const fullAccess =
  ticket.cost + Math.max(...floors.map((_, k) => minimum(k)));

export function balance(text: string) {
  const digits = text.trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(digits)) return undefined;
  const n = Number(digits.replaceAll(",", ""));
  // Keep room for subsequent wins and for returning a prepaid wager.
  return n <= 999_999_999_999 ? n : undefined;
}

function grant(s: GameState, ids: readonly PrizeId[]) {
  const p: Collection = (s.prizes ??= {
    owned: [],
    paid: {},
    equipped: {},
    spent: 0,
  });
  delete p.tutorial;
  for (const id of ids) {
    if (p.owned.includes(id)) continue;
    const cost = prizeById(id)!.cost;
    p.owned.push(id);
    p.paid[id] = cost;
    p.spent += cost;
  }
}

export const presets = {
  all: "全景品を取得",
  reset: "景品をリセット",
  before: "入荷の1点前",
  ready: "チケット入荷済み",
};
export type Preset = keyof typeof presets;

export function setPrizes(s: GameState, preset: Preset) {
  if (s.spin || s.casino?.inside !== undefined) return false;
  if (preset === "all") {
    grant(
      s,
      prizes.map((p) => p.id),
    );
    return true;
  }
  // A casino cannot be restored without its ticket.
  delete s.casino;
  delete s.prizes;
  const count =
    preset === "reset" ? 0 : preset === "before" ? arrival - 1 : arrival;
  grant(
    s,
    prizes.slice(0, count).map((p) => p.id),
  );
  if (count) {
    // Any of the three visible items should leave enough for the ticket and B3F.
    const extra = count < arrival ? prizes[count + shelfSize - 1].cost : 0;
    s.coins = Math.max(s.coins, fullAccess + extra);
  }
  return true;
}

export function enterCasino(s: GameState, k?: number) {
  if (
    s.spin ||
    s.casino?.inside !== undefined ||
    (k !== undefined && !floors[k])
  )
    return false;
  grant(s, ["ticket"]);
  unlock(s);
  if (k === undefined) return true;
  s.coins = Math.max(s.coins, minimum(k));
  return admit(s, k);
}

export function floorInfo(s: GameState, k: number) {
  const c = s.casino;
  const floor = c?.floors[k];
  const seated = c?.normal && c.inside === k;
  const games = floor ? played(floor) + (seated ? s.games : 0) : 0;
  const ready =
    !!floor?.seats.length &&
    !floor.reason &&
    games < limit &&
    floor.day >= localDay();
  return { floor, games, ready, seated };
}

export function stageTurnover(s: GameState, k: number, midnight: boolean) {
  const c = s.casino;
  const { floor, games, ready, seated } = floorInfo(s, k);
  if (!c || s.spin || !ready || !floor || (c.inside !== undefined && !seated))
    return false;
  if (midnight) {
    // Exercise the real midnight path for this floor, including any outstanding wins.
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    floor.day = localDay(yesterday);
    checkFloor(c, k);
  } else {
    if (games >= limit - 1) return false;
    // Move only the floor's limit. Never fabricate spins in the six histories.
    floor.debugGames = (floor.debugGames ?? 0) + limit - 1 - games;
  }
  return true;
}
