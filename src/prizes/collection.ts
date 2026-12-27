import type { GameState } from "../engine/types.ts";
import {
  prizes,
  prizeById,
  type Kind,
  type Prize,
  type PrizeId,
} from "./catalog.ts";

export const positions = {
  panel: ["panel"],
  figure: ["front"],
  badge: ["badge", "badgeRight"],
  plush: ["plush", "plushRight"],
  book: [],
  photo: [],
  ticket: [],
  pass: [],
} as const satisfies Record<Kind, readonly string[]>;
export type Slot = (typeof positions)[Kind][number];
export const slots = Object.values(positions).flat();
export type Display = Partial<Record<Slot, PrizeId>>;
export interface Collection {
  tutorial?: "welcome" | "decorate";
  owned: PrizeId[];
  paid: Partial<Record<PrizeId, number>>;
  equipped: Display;
  spent: number;
}
type Wallet = Pick<GameState, "coins" | "prizes">;

export const unlockMedals = 1000;

// A collection is created once, even if spending later drops the balance
// below the threshold. A pending introduction can wait for a safe break.
export function unlockShop(s: Wallet) {
  if (s.prizes || s.coins < unlockMedals) return false;
  s.prizes = {
    tutorial: "welcome",
    owned: [],
    paid: {},
    equipped: {},
    spent: 0,
  };
  return true;
}

export const shelfSize = 3;

function nextThree(owned: PrizeId[]) {
  return prizes.filter((item) => !owned.includes(item.id)).slice(0, shelfSize);
}

export function stock(s: Wallet) {
  return s.prizes ? nextThree(s.prizes.owned) : [];
}

export function placed(equipped: Display, item: Prize) {
  return slots.find((slot) => equipped[slot] === item.id);
}

export function suggestedSlot(equipped: Display, item: Prize) {
  const choices = positions[item.kind];
  const preferred =
    item.id === "nagiPlush" ||
    item.id === "nagiGuitar" ||
    item.id === "nagiMoon" ||
    item.id === "nagiStatue" ||
    item.id === "shamisen"
      ? choices[1]
      : choices[0];
  if (preferred && !equipped[preferred]) return preferred;
  return choices.find((slot) => !equipped[slot]) ?? preferred;
}

function fits(item: Prize, slot: Slot) {
  return positions[item.kind].some((position) => position === slot);
}

// Tapping the current slot puts a prize away. Moving onto another
// equipped prize swaps the pair without ever duplicating an item.
export function decorate(s: Wallet, id: PrizeId, to: Slot) {
  const item = prizeById(id);
  const collection = s.prizes;
  if (!item || !collection?.owned.includes(id) || !fits(item, to)) return false;
  const next = { ...collection.equipped };
  const from = placed(next, item);
  if (from) {
    if (from !== to && next[to]) next[from] = next[to];
    else delete next[from];
  }
  if (from !== to) next[to] = id;
  collection.equipped = next;
  return true;
}

export function exchange(s: Wallet, id: PrizeId, to?: Slot) {
  // The displayed balance includes loans. Neither the wager nor the
  // payout counters participate in this transaction.
  const item = stock(s).find((prize) => prize.id === id);
  if (!item || s.coins < item.cost || (to !== undefined && !fits(item, to)))
    return false;
  const collection = s.prizes;
  if (!collection || collection.tutorial) return false;
  collection.owned.push(id);
  collection.paid[id] = item.cost;
  collection.spent += item.cost;
  s.coins -= item.cost;
  if (to !== undefined) decorate(s, id, to);
  return true;
}

export function restorePrizes(s: Wallet, saved?: Collection) {
  if (saved === undefined) return;
  if (
    !saved ||
    !Array.isArray(saved.owned) ||
    saved.owned.length > prizes.length ||
    !saved.paid ||
    typeof saved.paid !== "object" ||
    Array.isArray(saved.paid) ||
    Object.keys(saved.paid).length !== saved.owned.length ||
    !saved.equipped ||
    typeof saved.equipped !== "object" ||
    Array.isArray(saved.equipped)
  )
    throw Error("invalid prize collection");
  const owned: PrizeId[] = [];
  const paid: Collection["paid"] = {};
  let spent = 0;
  // The current shelf and prices can change after a purchase.
  for (const id of saved.owned) {
    const item = prizeById(id);
    const cost = saved.paid[id];
    if (
      !item ||
      owned.includes(item.id) ||
      !Object.hasOwn(saved.paid, id) ||
      typeof cost !== "number" ||
      !Number.isSafeInteger(cost) ||
      cost <= 0
    )
      throw Error("invalid prize");
    owned.push(item.id);
    paid[id] = cost;
    spent += cost;
  }
  if (!Number.isSafeInteger(spent) || spent !== saved.spent)
    throw Error("invalid exchange total");
  const equipped: Display = {};
  for (const [name, id] of Object.entries(saved.equipped)) {
    const slot = slots.find((position) => position === name);
    const item = prizeById(id);
    if (
      !slot ||
      !item ||
      !owned.includes(item.id) ||
      !fits(item, slot) ||
      placed(equipped, item)
    )
      throw Error("invalid decoration");
    equipped[slot] = item.id;
  }
  const { tutorial } = saved;
  if (
    tutorial !== undefined &&
    (owned.length || (tutorial !== "welcome" && tutorial !== "decorate"))
  )
    throw Error("invalid shop introduction");
  // Saves from the two-page introduction can be on either page.
  s.prizes = { owned, paid, equipped, spent };
  if (tutorial) s.prizes.tutorial = "welcome";
}
