import { backstage } from "../build.ts";
import { canClaimPass } from "./pass.ts";
import { $, element } from "../dom.ts";
import type { GameState } from "../engine/types.ts";
import { illustration, product } from "./art.ts";
import {
  isFigureOrPlush,
  isReadable,
  prizes,
  pass,
  prizeById,
  type Prize,
  type Readable,
} from "./catalog.ts";
import {
  decorate,
  exchange,
  placed,
  positions,
  slots,
  shelfSize,
  stock,
  type Slot,
} from "./collection.ts";
import { icon } from "./icons.ts";
import { readStrategy } from "./strategy.ts";
import { readImage } from "./reader.ts";
import {
  arrows,
  card,
  description,
  detail,
  empty,
  greeting,
  hint,
  layout,
  number,
  order,
  side,
} from "./view.ts";

interface Host {
  claim?: () => Promise<boolean>;
  state: () => GameState;
  show: (html: string) => void;
  save: () => Promise<boolean>;
  sync: () => boolean;
  ticket?: (mine: boolean) => void;
}

export function showShop(host: Host, inventory = false) {
  if (host.sync()) return;
  const collection = host.state().prizes;
  if (!collection || collection.tutorial) return;
  host.show(layout());
  const panel = $("panel");
  if (panel.open && panel.dataset.page === "shop")
    openShop(host, panel, inventory);
}

// Selection and the most recent arrival only live until the shop closes.
function openShop(host: Host, panel: HTMLDialogElement, inventory: boolean) {
  const s = host.state();
  const screen = $("shopScreen"),
    market = $("market"),
    catalog = $("catalog");
  const sheet = $("showcase"),
    popup = $("prizePopup"),
    dock = element(".dock", screen);
  const equipped = () => s.prizes?.equipped ?? {};
  let mine = inventory,
    scroll = 0;
  let selected: Prize | undefined, fresh: Prize | undefined;
  let timer: number | undefined;

  const passPending = () => !!host.claim && !backstage;
  const locked = (item: Prize) => item.kind === "pass" && !canClaimPass(s);
  function visible(): Prize[] {
    const items: Prize[] = mine
      ? (s.prizes?.owned ?? []).map((id) => prizeById(id)!).reverse()
      : stock(s);
    if (mine) {
      if (host.claim && backstage) items.unshift(pass);
    } else if (passPending() && items.length < shelfSize) items.push(pass);
    return items;
  }
  function draw() {
    const items = visible();
    const hasNonWearable =
      mine && items.some((p) => p.kind === "pass" || isReadable(p));
    const remaining =
      prizes.length - (s.prizes?.owned.length ?? 0) + Number(passPending());
    const funds = $("funds");
    const digits = number(s.coins);
    funds.textContent = digits;
    funds.toggleAttribute("data-long", digits.length > 8);
    funds.style.setProperty("--digits", String(digits.length));
    $("storefront").setAttribute("aria-pressed", String(!mine));
    $("inventory").setAttribute("aria-pressed", String(mine));
    $("greeting").innerHTML = greeting(
      mine,
      items.length,
      !!fresh,
      hasNonWearable,
    );
    $("shelfTitle").innerHTML = mine
      ? icon("bag") + "持ちもの"
      : icon("note") + "品ぞろえ";
    $("shelfHint").textContent = mine
      ? items.length && !hasNonWearable
        ? "選んで着け替えられます"
        : ""
      : remaining && remaining <= shelfSize
        ? `あと${remaining}点で全部そろいます`
        : "";
    catalog.className = !items.length
      ? "empty"
      : mine
        ? "cabinet-items"
        : "on-sale";
    catalog.innerHTML = items.length
      ? items
          .map((item) =>
            card(
              item,
              mine,
              s.coins,
              equipped(),
              !mine && item === fresh,
              !!s.casino,
            ),
          )
          .join("")
      : empty(mine);
    screen.querySelector("#enterCasino")?.remove();
    if (!mine && s.prizes?.owned.includes("ticket") && !s.casino?.normal) {
      const label = s.spin
        ? "リール停止後に利用できます"
        : s.casino
          ? "裏カジノへ"
          : "店主に話しかける";
      catalog.insertAdjacentHTML(
        "afterend",
        `<button class="primary entry" id="enterCasino" ${s.spin ? "disabled" : ""}>${label}${icon("next")}</button>`,
      );
      $("enterCasino").onclick = () => enter();
    }
  }
  function enter() {
    if (
      host.sync() ||
      s !== host.state() ||
      s.casino?.normal ||
      !s.prizes?.owned.includes("ticket")
    )
      return;
    host.ticket?.(mine);
  }
  function clearNotice() {
    clearTimeout(timer);
    $("purchaseNews").textContent = $("prizeNotice").textContent = "";
  }
  function announce(message: string) {
    clearNotice();
    $(selected ? "prizeNotice" : "purchaseNews").textContent = message;
    timer = window.setTimeout(clearNotice, 2400);
  }
  function changeTab(showMine: boolean) {
    mine = showMine;
    clearNotice();
    draw();
    market.scrollTop = 0;
    $(mine ? "inventory" : "storefront").focus({ preventScroll: true });
  }
  $("storefront").onclick = () => changeTab(false);
  $("inventory").onclick = () => changeTab(true);

  const tile = () =>
    catalog.querySelector<HTMLElement>('[aria-expanded="true"]');
  function showSelection() {
    const target = tile();
    if (!target || !selected) return;
    const bounds = market.getBoundingClientRect();
    const room = Math.max(
      0,
      screen.clientHeight - sheet.offsetHeight - 52 - 19,
    );
    const pos = target.getBoundingClientRect();
    market.style.setProperty(
      "--reveal",
      Math.max(0, market.clientHeight - room + 10) + "px",
    );
    if (pos.bottom > bounds.top + room || pos.top < bounds.top + 5) {
      const top = pos.top - bounds.top + market.scrollTop;
      market.scrollTop = Math.min(
        top + (pos.height - room) / 2,
        Math.max(top - 6, 0),
      );
    }
  }
  function select(item: Prize) {
    clearNotice();
    if (!selected) scroll = market.scrollTop;
    selected = item;
    tile()?.setAttribute("aria-expanded", "false");
    catalog
      .querySelector(`[data-item="${item.id}"]`)
      ?.setAttribute("aria-expanded", "true");
    sheet.dataset.tone = item.tint;
    $("prizeDetail").innerHTML = detail(
      item,
      mine,
      s.coins,
      equipped(),
      visible().length > 1,
      !!s.casino,
      !!s.casino?.normal || !!s.spin,
      !mine && locked(item),
    );
    sheet.inert = false;
    dock.inert = true;
    sheet.scrollTop = 0;
    showSelection();
  }
  function dismiss(restore = true) {
    if (!selected) return;
    const active = tile();
    active?.setAttribute("aria-expanded", "false");
    selected = undefined;
    sheet.inert = true;
    dock.inert = false;
    market.style.removeProperty("--reveal");
    market.scrollTop = scroll;
    if (restore) active?.focus();
    clearNotice();
  }
  $("dismiss").onclick = () => dismiss();
  const resize = new ResizeObserver(showSelection);
  resize.observe(sheet);
  resize.observe(market);
  market.onclick = (event) => {
    const button =
      event.target instanceof Element ? event.target.closest("button") : null;
    if (!button) return dismiss();
    if (button.hasAttribute("data-switch")) return changeTab(!mine);
    const item = visible().find((p) => p.id === button.dataset.item);
    if (!item) return;
    if (mine && isReadable(item)) return openReader(item);
    select(item);
    const target =
      sheet.querySelector<HTMLElement>(".primary:enabled") ?? $("dismiss");
    target.focus({ preventScroll: true });
  };

  function openReader(item: Readable) {
    if (item.id === "strategy") readStrategy(popup);
    else readImage(popup, item);
  }

  function modal(name: string, title: string, html: string) {
    popup.className = name;
    popup.innerHTML = `<button id="popupClose" class="x" aria-label="閉じる">${icon("cross")}</button>
      <h2 id="prizeTitle">${title}</h2>${html}`;
    $("popupClose").onclick = () => popup.close();
    if (!popup.open) popup.showModal();
    popup.scrollTop = 0;
  }
  function enlarge(item: Prize) {
    const views =
      item.kind === "plush"
        ? `<div class="orient" role="group" aria-label="ぬいぐるみの向き">
      <button data-view="front" aria-pressed="true">正面</button>
      <button data-view="side" aria-pressed="false">横</button>
      <button data-view="back" aria-pressed="false">後ろ</button>
    </div>`
        : "";
    modal(
      "zoomed",
      item.name,
      `<div class="large-stage" data-tone="${item.tint}">
      <div class="big-art ${item.kind}">${product(item, { guided: !!s.casino, mine })}${views}</div>${arrows(visible().length > 1)}
      </div><p>${description(item, mine)}</p>`,
    );
    for (const button of popup.querySelectorAll<HTMLButtonElement>(
      "[data-view]",
    )) {
      button.onclick = () => {
        const view = button.dataset.view;
        if (view !== "front" && view !== "side" && view !== "back") return;
        const box = element(".big-art", popup);
        box.dataset.angle = view;
        element("img", box).outerHTML = illustration(item, view);
        for (const b of box.querySelectorAll("button"))
          b.setAttribute("aria-pressed", String(b === button));
      };
    }
  }

  function confirm(item: Prize) {
    const offered = visible();
    if (!offered.includes(item) || s.coins < item.cost || locked(item)) return;
    modal("order", "交換の確認", order(item, s.coins, equipped()));
    const wear = popup.querySelector<HTMLInputElement>("#wearNow");
    const choices = popup.querySelector<HTMLElement>(".mount-side");
    const commit = element(HTMLButtonElement, "#commit");
    function destination() {
      if (!wear?.checked) return undefined;
      if (!choices) return positions[item.kind][0];
      const radio = choices.querySelector<HTMLInputElement>("input:checked");
      return slots.find((slot) => slot === radio?.value);
    }
    function update() {
      const slot = destination();
      if (choices) choices.hidden = !slot;
      $("slotText").textContent = hint(item, equipped(), slot);
      commit.textContent =
        item.kind === "photo"
          ? "交換して見る"
          : item.kind === "book"
            ? "交換して読む"
            : !slot
              ? "交換する"
              : isFigureOrPlush(item)
                ? "交換して飾る"
                : "交換して装着";
    }
    update();
    if (wear) wear.onchange = update;
    if (choices) choices.onchange = update;
    $("cancel").onclick = () => popup.close();
    commit.onclick = () => {
      if (!popup.open || host.sync() || s !== host.state()) return;
      if (item.kind === "pass") {
        if (!host.claim || backstage || !canClaimPass(s) || commit.disabled)
          return;
        commit.disabled = true;
        void host.claim().then((ok) => {
          if (!popup.open || !commit.isConnected) return;
          if (!ok) {
            commit.disabled = false;
            $("slotText").textContent =
              "保存できませんでした。もう一度お試しください。";
            return;
          }
          popup.close();
          dismiss(false);
          changeTab(true);
          announce("デバッグ機能を解放しました");
        });
        return;
      }
      const slot = destination();
      if (!exchange(s, item.id, slot)) return;
      void host.save();
      const remaining = visible();
      fresh =
        remaining.find((next) => !offered.includes(next)) ??
        remaining.find((next) => next === fresh);
      if (!isReadable(item)) popup.close();
      dismiss(false);
      if (item.kind === "ticket") return enter();
      draw();
      market.scrollTop = 0;
      const entry =
        catalog.querySelector<HTMLElement>(".arrival") ??
        element("button", catalog);
      entry.focus({ preventScroll: true });
      const verb = !slot
        ? "持ちものに追加しました"
        : isFigureOrPlush(item)
          ? side[slot] + "に飾りました"
          : "交換して装着しました";
      announce(`「${item.name}」を${verb}`);
      if (isReadable(item)) openReader(item);
    };
  }

  function dress(item: Prize, slot: Slot) {
    if (host.sync() || s !== host.state()) return;
    const from = placed(equipped(), item);
    const moving = from && from !== slot,
      swap = moving && equipped()[slot];
    if (!decorate(s, item.id, slot)) return;
    void host.save();
    draw();
    select(item);
    element(`[data-slot="${slot}"]`, sheet).focus({ preventScroll: true });
    const doll = isFigureOrPlush(item);
    const verb =
      from === slot
        ? doll
          ? "しまいました"
          : "外しました"
        : moving
          ? side[slot] + "へ移しました"
          : (side[slot] ? side[slot] + "に" : "") +
            (doll ? "飾りました" : "装着しました");
    announce(
      swap
        ? `左右の${doll ? "ぬいぐるみ" : "缶バッジ"}を入れ替えました`
        : `「${item.name}」を${verb}`,
    );
  }
  screen.onclick = (event) => {
    if (!selected || !(event.target instanceof Element)) return;
    const button = event.target.closest("button");
    if (!button) return;
    const { step, slot, read } = button.dataset;
    if (step) {
      const items = visible();
      const next =
        items[
          (items.indexOf(selected) + Number(step) + items.length) % items.length
        ];
      select(next);
      if (popup.open) enlarge(next);
      element(`[data-step="${step}"]`, popup.open ? popup : sheet).focus({
        preventScroll: true,
      });
    } else if (button.id === "expand") enlarge(selected);
    else if (button.id === "buy") confirm(selected);
    else if (button.hasAttribute("data-enter") && mine) enter();
    else if (read !== undefined && mine && isReadable(selected))
      openReader(selected);
    else if (slot) {
      const to = slots.find((key) => key === slot);
      if (to) dress(selected, to);
    }
  };
  popup.onclick = (e) => {
    if (e.target !== popup || popup.classList.contains("reader")) return;
    const r = popup.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      popup.close();
  };
  const escape = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || (!selected && !popup.open)) return;
    event.preventDefault();
    if (popup.open) popup.close();
    else dismiss();
  };
  panel.addEventListener("keydown", escape);
  panel.addEventListener(
    "close",
    () => {
      clearTimeout(timer);
      resize.disconnect();
      if (popup.open) popup.close();
      panel.removeEventListener("keydown", escape);
    },
    { once: true },
  );
  const grip = element(".grip", sheet);
  let start: number | undefined;
  grip.onpointerdown = (e) => {
    start = e.clientY;
    grip.setPointerCapture(e.pointerId);
    sheet.style.transition = "none";
  };
  grip.onpointermove = (e) => {
    if (start !== undefined)
      sheet.style.transform = `translateY(${Math.max(0, e.clientY - start)}px)`;
  };
  grip.onpointerup = grip.onpointercancel = (e) => {
    if (start === undefined) return;
    const delta = e.clientY - start;
    start = undefined;
    sheet.style.transition = sheet.style.transform = "";
    if (e.type === "pointerup" && (delta > 60 || Math.abs(delta) < 4))
      dismiss();
  };
  draw();
}
