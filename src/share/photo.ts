import { $, type Action } from "../dom.ts";
import { card } from "./card.ts";
import type { Score } from "./score.ts";
import "./photo.css";

// A separate target keeps the TOTAL live region and the rest of the LCD inert.
export function installPhoto(recap: HTMLElement, x: string, open: Action) {
  const photo = document.createElement("button");
  photo.type = "button";
  photo.id = "sharePhoto";
  photo.hidden = true;
  photo.setAttribute("aria-label", "Xで投稿（今回のライブ結果を確認）");
  photo.setAttribute("aria-haspopup", "dialog");
  photo.innerHTML =
    '<span aria-hidden="true"></span><span>' + x + "で投稿</span>";
  photo.onclick = open;
  recap.after(photo);
  const shot = photo.firstElementChild!;
  const amount = $("tourValue");
  // Recheck the actual digit width after fonts load or the cabinet resizes.
  // Visibility keeps a suppressed button measurable but untappable.
  const fit = new ResizeObserver(() => {
    const box = photo.getBoundingClientRect();
    const value = amount.getBoundingClientRect();
    photo.toggleAttribute(
      "data-crowded",
      box.left < value.right && box.bottom > value.top,
    );
  });
  let shown: Score | undefined;
  function clear() {
    if (!shown) return;
    shown = undefined;
    fit.disconnect();
    photo.hidden = true;
    photo.removeAttribute("data-crowded");
    shot.replaceChildren();
  }
  function show(result: Score) {
    if (shown?.text === result.text && shown.moon === result.moon) return;
    shown = result;
    shot.textContent = "LIVE RUSH";
    photo.hidden = false;
    fit.observe(photo);
    fit.observe(amount);
    void card(result, true)
      .then((canvas) => {
        if (shown === result) shot.replaceChildren(canvas);
      })
      .catch(() => {
        // Leave the caption available for a text-only post.
      });
  }
  return { show, clear };
}
