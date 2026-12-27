import { needsMedals } from "./engine/medals.ts";
import { awaitsJudge } from "./engine/live-judge.ts";
import { hasBetResult } from "./engine/results.ts";
import { $ } from "./dom.ts";
import type { Action } from "./dom.ts";
import type { GameState } from "./engine/types.ts";

export function buttonAction(
  s: GameState,
  { movie, reveal }: { movie: boolean; reveal?: boolean },
) {
  if (reveal) return "wait";
  if (movie) return "skip";
  if (awaitsJudge(s)) return "open";
  if (s.judge?.step === "ready") return "judge";
  if (s.spin) return "stop";
  if (needsMedals(s)) return "credit";
  if (!s.resultBet && hasBetResult(s)) return "bet";
  return s.replay ? "replay" : "start";
}
// A click can be ignored by a dialog, or just finish the SKY or DRIVE tally.
// A spin or a LIVE JUDGE step can advance even while the controls show "wait".
export function panelInput(
  s: GameState,
  command: ReturnType<typeof buttonAction>,
  play: () => "settled" | void,
): ReturnType<typeof buttonAction> | "settled" | undefined {
  const spin = s.spin;
  const stopped = spin?.stopped.length;
  const step = s.judge?.step;
  const result = play();
  if (result === "settled") return result;
  if (command === "start" || command === "replay") {
    if (!spin && s.spin) return command;
  } else if (command === "stop") {
    if (spin && s.spin?.stopped.length !== stopped) return command;
  } else if (command === "judge" || command === "open") {
    if (s.judge?.step !== step) return command;
  } else if (command !== "wait" && $("lowerPanel").dataset.action !== command)
    return command;
  return undefined;
}
const labels = {
  wait: "演出中",
  open: "LIVE JUDGE 開始",
  judge: "LIVE JUDGE 7揃い",
  skip: "演出をスキップ",
  stop: "リール停止",
  start: "回転開始",
  bet: "MAX BET",
  replay: "リプレイ",
  credit: "メダルを借りる",
};
export function paintControls(
  action: ReturnType<typeof buttonAction>,
  underground = false,
) {
  for (const id of ["lowerPanel", "lever"] as const) {
    const control = $(id);
    control.dataset.action = action;
    const label = id === "lowerPanel" ? "下部パネル" : "レバー";
    const verb =
      action === "credit" && underground ? "メダル不足" : labels[action];
    control.setAttribute("aria-label", label + " " + verb);
  }
}
// Keep the lever base still and leave the manual drag gesture independent.
export function strikeLever() {
  const lever = $("lever");
  if (lever.classList.contains("strike")) {
    lever.classList.remove("strike");
    lever.getBoundingClientRect(); // Restart a rapid second spin before the knob resets.
  }
  lever.classList.add("strike");
  lever.onanimationend = () => lever.classList.remove("strike");
}
export function feedback(s: GameState, mode: "stop" | "lever" | "bet" | "win") {
  if (!s.vibrate || typeof navigator.vibrate !== "function") return;
  const duration = { stop: 12, lever: 20, bet: 8, win: [22, 36, 36] }[mode];
  try {
    navigator.vibrate(duration);
  } catch {
    /* Some web views block tactile feedback. */
  }
}

// Use pointer capture for a lever pull even when the finger leaves the key.
// A pull or a press during the wait must not stop a reel on release.
function bindCabinetControl(
  button: HTMLButtonElement,
  play: Action,
  onWait: Action,
) {
  const canPull = () =>
    ["start", "replay", "open", "judge"].includes(button.dataset.action ?? "");
  let press: { id: number; y: number } | null = null,
    suppressedPointer: number | null = null;
  const reset = () => {
    press = null;
    button.style.removeProperty("--throw");
  };
  button.onpointerdown = (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    suppressedPointer = null;
    if (button.dataset.action === "wait") {
      suppressedPointer = event.pointerId;
      onWait();
      return;
    }
    if (!canPull()) return;
    press = { id: event.pointerId, y: event.clientY };
    button.setPointerCapture(event.pointerId);
  };
  button.onpointermove = (event) => {
    if (press?.id !== event.pointerId) return;
    const distance = Math.max(0, event.clientY - press.y);
    button.style.setProperty("--throw", Math.min(18, distance / 2) + "px");
  };
  button.onpointerup = (event) => {
    if (press?.id !== event.pointerId) return;
    const dragged = event.clientY - press.y >= 20;
    reset();
    if (!dragged) return;
    suppressedPointer = event.pointerId;
    if (canPull()) play();
  };
  button.onpointercancel = (event) => {
    if (!event.isPrimary) return;
    suppressedPointer = null;
    reset();
  };
  button.onlostpointercapture = reset;
  button.onclick = (event) => {
    if (
      event.detail &&
      suppressedPointer !== null &&
      (!("pointerId" in event) || event.pointerId === suppressedPointer)
    ) {
      suppressedPointer = null;
      return;
    }
    play();
  };
}

export function bindCabinetInputs(
  cabinet: HTMLElement,
  state: () => GameState,
  action: () => ReturnType<typeof buttonAction>,
  play: () => "settled" | void,
  reserveLever: Action,
  takeControl: Action,
) {
  // Cancel the timer on contact, before a lever drag or long press can be
  // overtaken by another automatic stop. Click covers keyboard activation.
  for (const type of ["pointerdown", "click"] as const)
    cabinet.addEventListener(
      type,
      (event) => {
        if (
          event.button === 0 &&
          event.target instanceof Element &&
          event.target.closest("#lever, #lowerPanel, .stops button, .reel")
        )
          takeControl();
      },
      true,
    );
  bindCabinetControl($("lever"), play, reserveLever);
  const lowerPanel = $("lowerPanel");
  bindCabinetControl(
    lowerPanel,
    () => {
      const command = action();
      const accepted = panelInput(state(), command, play);
      if (accepted) lowerPanel.dataset.accepted = accepted;
    },
    reserveLever,
  );
}
