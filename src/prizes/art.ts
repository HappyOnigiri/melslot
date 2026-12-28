import { $ } from "../dom.ts";
import { asset } from "../files.ts";
import { prizeById, type Prize } from "./catalog.ts";
import { slots, type Display } from "./collection.ts";

export function illustration(
  item: Prize,
  view: "front" | "side" | "back" = "front",
  guided = false,
) {
  if (item.kind === "pass")
    return `<img class="pass-art" src="${asset("assets/prizes/backstage.svg")}" alt="">`;
  if (item.kind === "ticket")
    return `<img class="ticket-art" src="${asset(guided ? "assets/casino/redeemed.svg" : "assets/casino/ticket.svg")}" alt="">`;
  if (item.kind === "panel") {
    const url = asset("assets/" + item.file);
    return `<img src="${url}" alt="" style="object-position:${item.position}">`;
  }
  if (item.id === "strategy")
    return `<span class="booklet" aria-hidden="true"><b><em>非公式</em>攻略情報</b>
      <img src="${asset("assets/live-snapshot.webp")}" alt=""><small>設定示唆 全８枚</small></span>`;
  const angle = view === "front" ? "" : "-" + view;
  const url = asset(`assets/prizes/${item.id}${angle}.webp`);
  return `<img class="${item.kind}-art" src="${url}" alt="">`;
}

export function product(item: Prize, { guided = false, mine = false } = {}) {
  if (item.kind === "photo" && !mine) {
    const url = asset(`assets/prizes/${item.id}-sealed.svg`);
    return `<img class="envelope-art" src="${url}" alt="封蝋で閉じた白い封筒">`;
  }
  const image = illustration(item, "front", guided);
  return item.kind === "panel"
    ? `<span class="plate-art"><span>${image}</span></span>`
    : image;
}

// Placement replaces the display object. Spins, stops and payouts need
// no DOM work and never restart an image load.
let displayed: Display | undefined;
export function showDecorations(equipped?: Display) {
  if (equipped === displayed) return;
  displayed = equipped;
  const figure = prizeById(equipped?.front);
  $("frontDecoration").innerHTML = figure ? illustration(figure) : "";
  $("decorations").innerHTML = slots
    .filter((slot) => slot !== "front")
    .map((slot) => {
      const item = prizeById(equipped?.[slot]);
      return item
        ? `<span data-slot="${slot}" data-placed="${item.id}">${illustration(item)}</span>`
        : "";
    })
    .join("");
}
