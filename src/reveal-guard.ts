import { debugEnabled } from "./build.ts";
import { $ } from "./dom.ts";

// Do not defer input. In particular, releasing a finger after the signal
// goes out must not turn a press during the show into the first reel stop.
export function revealGuard() {
  let locked = false;
  let held = false;
  const debug = (e: Event) =>
    debugEnabled &&
    e.target instanceof Element &&
    !!e.target.closest("#debugPanel, #debugToggle, #debugShade");
  function block(e: Event) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }
  window.addEventListener(
    "pointerdown",
    (event) => {
      if (event.isPrimary) held = locked && !debug(event);
      if (locked && !debug(event)) block(event);
    },
    true,
  );
  window.addEventListener(
    "click",
    (event) => {
      if (debug(event)) return;
      if (locked || (held && event.detail > 0)) block(event);
    },
    true,
  );
  window.addEventListener(
    "keydown",
    (event) => {
      if (
        !locked ||
        debug(event) ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      )
        return;
      if (event.key !== "Tab") block(event);
    },
    true,
  );

  return (busy: boolean) => {
    if (locked === busy) return;
    locked = busy;
    for (const id of [
      "album",
      "skills",
      "shop",
      "menu",
      "lever",
      "lowerPanel",
    ] as const)
      $(id).disabled = busy;
  };
}
