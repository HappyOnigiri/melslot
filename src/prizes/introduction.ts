import { openFromIntro } from "../cabinet-panel.ts";
import { $, type Action, type Dialog } from "../dom.ts";
import type { GameState } from "../engine/types.ts";
import { illustration } from "./art.ts";
import { stock } from "./collection.ts";
import { icon } from "./icons.ts";
import { clerk } from "./view.ts";

export function introduceShop(
  s: GameState,
  dialog: Dialog,
  save: Action,
  sync: () => boolean,
  enter: Action = () => $("shop").click(),
) {
  const collection = s.prizes;
  const panel = $("panel");
  if (
    !collection?.tutorial ||
    s.spin ||
    panel.open ||
    $("cabinet").inert ||
    document.hidden
  )
    return;
  const [badge, picture, doll] = stock(s);
  dialog(
    "景品交換所オープン！",
    `<div id="shopIntro">
    <div class="intro-art">
      ${clerk()}
      <div class="samples" aria-hidden="true">
        ${illustration(picture)}${illustration(badge)}${illustration(doll)}
      </div>
    </div>
    <div class="intro-content">
      <h3>メダルで景品を交換しよう</h3>
      <p>交換した景品は「持ちもの」から<br>何度でも無料で着け替えられます。<br>交換所は筐体右上の ${icon("store")} から開けます。</p>
      <div class="shop-actions">
        <button id="shopLater">遊技に戻る</button>
        <button id="shopEnter">${icon("store")} 交換所へ</button>
      </div>
    </div>
  </div>`,
  );
  if (!panel.open) return;
  $("greeting").innerHTML = "いらっしゃい！<br>台を飾ってね！";
  const prevent = (event: Event) => event.preventDefault();
  panel.addEventListener("cancel", prevent);
  panel.addEventListener(
    "close",
    () => panel.removeEventListener("cancel", prevent),
    { once: true },
  );
  function finish(open: boolean) {
    if (sync() || !collection?.tutorial) return;
    delete collection.tutorial;
    save();
    if (open) openFromIntro(enter);
    else panel.close();
  }
  $("shopLater").onclick = () => finish(false);
  $("shopEnter").onclick = () => finish(true);
  $("shopEnter").focus({ preventScroll: true });
}
