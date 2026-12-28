import { rateOf } from "./casino/rules.ts";
import { rewardDigits } from "./reward-digits.ts";
import { $ } from "./dom.ts";
import { latest } from "./engine/results.ts";
import type { GameState, LiveSummary } from "./engine/types.ts";
import { asset } from "./files.ts";
import { liveShots, liveTier } from "./live-result.ts";
import { scenePicture } from "./scene-loading.ts";
import { curtainFiles } from "./scene-files.ts";
import type { Curtain } from "./premiere.ts";
import { payoutSteps } from "./reward-steps.ts";
import { playingResult } from "./verdict-still.ts";
import "./styles/live-result.css";

const recap = $("recap");
const amount = $("tourValue");

const still = document.createElement("div");
still.id = "tourStill";
still.setAttribute("aria-hidden", "true");
recap.prepend(still);

// Keep just one full-size image. Decode during a public ST, never in
// response to a pending win. A late load can only reveal its own node.
let pending: HTMLImageElement | undefined;
function image(tier: number) {
  const { file, fallback } = liveShots[tier];
  if (pending?.dataset.shot === file) return pending;
  const art = new Image();
  pending = art;
  art.alt = "";
  art.decoding = "async";
  art.dataset.shot = file;
  art.onload = () => art.setAttribute("data-ready", "");
  art.onerror = () => {
    if (pending !== art) return;
    if (art.hasAttribute("data-fallback")) {
      pending = undefined;
      art.remove();
      return;
    }
    art.setAttribute("data-fallback", "");
    art.src = asset("assets/" + fallback + ".webp");
  };
  art.src = asset("assets/" + file + ".webp");
  return art;
}

function textSpan(text: string) {
  const span = document.createElement("span");
  span.textContent = text;
  return span;
}

// Only the selected picture goes under TOTAL. A slow request must never
// expose the ordinary shot or let a previous result replace the current one.
function curtain(id: Curtain, tier: number) {
  const layer = document.createElement("div");
  layer.dataset.curtain = id;
  const art = scenePicture(curtainFiles.pictures[id]);
  art.alt = "";
  layer.append(art);
  const ready = () => layer.setAttribute("data-ready", "");
  if (art.complete && art.naturalWidth) ready();
  else
    art.decode().then(ready, () => {
      if (layer.isConnected) layer.replaceWith(image(tier));
    });
  return layer;
}

function display(run: LiveSummary, rate: number) {
  const tier = liveTier(run);
  const { text, digits, places } = payoutSteps(run.paid * rate);
  recap.dataset.tier = String(tier);
  still.replaceChildren(run.curtain ? curtain(run.curtain, tier) : image(tier));
  amount.setAttribute("role", "group");
  amount.setAttribute("aria-label", "TOTAL " + text + " 枚");
  amount.style.setProperty("--places", String(places));
  const unit = textSpan(" 枚");
  unit.setAttribute("aria-hidden", "true");
  amount.replaceChildren(...rewardDigits(digits, "figure"), unit);
}

let game: GameState | undefined;
export function showRecap(s: GameState) {
  const fresh = game === s;
  game = s;
  const covered = s.verdict || s.bonusResult || playingResult(s);
  if (!covered && s.mode === "rush") image(liveTier(s));
  const run = s.resultBet && !s.bonusResult ? latest(s) : null;
  if (!run) {
    if (!recap.hidden) {
      recap.hidden = true;
      recap.removeAttribute("data-id");
      recap.removeAttribute("data-arrival");
      still.replaceChildren();
      pending = undefined;
    }
    return false;
  }
  const moving =
    fresh &&
    !document.hidden &&
    !$("panel").open &&
    !recap.closest("[data-calm]");
  if (!moving) recap.removeAttribute("data-arrival");
  const id = JSON.stringify(run);
  if (fresh && recap.dataset.id === id) return true;
  recap.dataset.id = id;
  recap.toggleAttribute("data-arrival", moving);
  display(run, rateOf(s));
  recap.hidden = false;
  return true;
}
