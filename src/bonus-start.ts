import { playSample } from "./audio.ts";
import { spinCard } from "./spin-card.ts";
import { bonusCaption } from "./bonus-caption.ts";
import { element } from "./dom.ts";
import type { Banner } from "./engine/bonus-result.ts";
import type { GameState } from "./engine/types.ts";
import { cardSlot, drawTitle, holdTitle, titleCard } from "./title-card.ts";

const screen = element(".lcd");
const banner = spinCard();
const finale = cardSlot();
const deferred = new WeakMap<GameState, number>();

export function announceFinale(s: GameState, fast: boolean) {
  if (fast || document.hidden || s.parody || s.amountResult || s.legend?.climb)
    return;
  // Give a new DUAL BONUS addition the glass until the next lever.
  if (!s.spin && s.legend?.value) {
    deferred.set(s, s.games);
    return;
  }
  const card = titleCard("finaleFixed", ["フィナーレ", "確定"]);
  card.setAttribute("role", "status");
  card.style.setProperty("--title-ms", "2400ms");
  finale.show({ card, ms: 2400 });
  const plays = holdTitle(card, "finaleFixed", { fresh: true });
  playSample("jackpotHit", plays ? 0.6 : 0);
  if (plays) playSample("jackpotHit", 0.84);
}
// The words crash on the first beat of the song that each bonus starts.
// The second title of a pair leaves room for the stop order.
const openings = {
  opening: ["prologueStart", "prologueRow"],
  bonus: ["bigStart", "bigRow"],
  double: ["sevenStart", "sevenRow"],
  blue: ["sevenStart", "sevenRow"],
} as const;

export function bonusStart(
  s: GameState,
  award: Banner | null,
  payingDrive: boolean,
  fast: boolean,
) {
  if (s.finaleLocked && (award || payingDrive || deferred.get(s) === s.games))
    return announceFinale(s, fast);
  if (
    !award ||
    award.kind === "judge" ||
    award.kind === "legend" ||
    !s.spin?.opens ||
    s.bonusType !== award.kind ||
    fast ||
    document.hidden
  )
    return;
  const [free, above] = openings[award.kind];
  const ordered = screen.querySelector("#bonusOrder:not([hidden])");
  const name = ordered ? above : free;
  const card = titleCard(name, ["BONUS ", "START"]);
  card.id = "bonusStart";
  card.setAttribute("role", "status");
  // The counters show the name of the bonus. This one is only read out.
  const type = document.createElement("small");
  type.textContent = bonusCaption(award.kind);
  card.prepend(type);
  const { ms, impact } = drawTitle(card, name);
  banner.mount(screen, card, s.spin, ms);
  playSample("bonusStart", impact);
}

// A first or second stop keeps the start legible. The third stop, a
// modal, a transfer or another film immediately gets the stage back.
export function syncBonusStart(s: GameState, paused: boolean) {
  banner.sync(s.spin, paused);
  if (paused || !s.finaleLocked || s.parody) finale.clear();
}
