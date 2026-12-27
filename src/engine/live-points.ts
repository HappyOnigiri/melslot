import { giftInterval } from "./parameters/gifts.ts";
export { giftInterval, giftLimit, livePointLimit } from "./parameters/gifts.ts";
export function giftCount(points: number) {
  return Math.floor(points / giftInterval);
}
