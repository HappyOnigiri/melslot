import { openFromIntro } from "../cabinet-panel.ts";
import { $, type Action, type Dialog } from "../dom.ts";
import type { GameState } from "../engine/types.ts";
import { illustration } from "./art.ts";
import { stock, unlockMedals } from "./collection.ts";
import { icon } from "./icons.ts";
import { clerk, number } from "./view.ts";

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
    ${clerk()}
    <div class="intro-content">
      <div class="samples" aria-hidden="true">
        ${illustration(picture)}${illustration(badge)}${illustration(doll)}
      </div>
      <div id="shopLesson" aria-live="polite"></div>
      <div class="shop-actions">
        <button id="shopLater">遊技に戻る</button>
        <button id="shopNext"></button>
      </div>
    </div>
  </div>`,
  );
  if (!panel.open) return;
  function display() {
    const first = collection?.tutorial === "welcome";
    $("greeting").innerHTML = first
      ? "いらっしゃい！<br>開店だよ！"
      : "好きな景品で<br>台を飾ってね！";
    $("shopLesson").innerHTML = first
      ? `<h3>所持メダル ${number(unlockMedals)}枚達成！</h3>
        <p>メダルで好きな景品と交換できます。<br>景品を選ぶと、必要な枚数と<br>交換後の残り枚数を確認できます。</p>`
      : `<h3>景品を飾ろう</h3>
        <p>交換した景品は「持ちもの」から<br>何度でも無料で着け替えられます。<br>交換所は筐体右上の ${icon("store")} から開けます。</p>`;
    $("shopLater").hidden = first;
    $("shopNext").innerHTML = first
      ? `次へ ${icon("next")}`
      : `${icon("store")} 交換所へ`;
    $("shopNext").focus({ preventScroll: true });
  }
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
  $("shopNext").onclick = () => {
    if (collection.tutorial === "decorate") return finish(true);
    if (sync()) return;
    collection.tutorial = "decorate";
    save();
    display();
  };
  display();
}
