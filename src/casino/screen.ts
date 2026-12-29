import { openFromIntro } from "../cabinet-panel.ts";
import { $, element, type Action } from "../dom.ts";
import type { GameState } from "../engine/types.ts";
import { asset } from "../files.ts";
import { showShop } from "../prizes/screen.ts";
import { admit, checkFloor, leave, sit, unlock } from "./floors.ts";
import { finished, floors, rateOf } from "./rules.ts";
import { historyForVisit } from "./history.ts";
import { guide, foyer, hall } from "./view.ts";

interface Host {
  state: () => GameState;
  dialog: (title: string, html: string, page?: "shop") => void;
  save: Action;
  collection: () => Promise<boolean>;
  claim: () => Promise<boolean>;
  sync: () => boolean;
  change: (s: GameState) => void;
}
export function installCasino(host: Host) {
  const { state, dialog, save, sync } = host;
  const panel = $("panel");
  let mine = false;
  const selected = floors.map(() => 0);
  let timer: number | undefined;
  let finishTimer: number | undefined;

  function shop(inventory = false) {
    mine = inventory;
    showShop(
      {
        state,
        show: (html) => dialog("景品交換所", html, "shop"),
        sync,
        save: host.collection,
        claim: host.claim,
        ticket(fromInventory) {
          mine = fromInventory;
          openFromIntro(() => (state().casino ? lobby() : invite()));
        },
      },
      inventory,
    );
  }
  function backToShop() {
    openFromIntro(() => shop(mine));
  }
  function invite() {
    if (sync()) return;
    dialog("景品交換所", guide(state().coins, !!state().spin), "shop");
    $("later").onclick = backToShop;
    $("respond").onclick = () => {
      if (sync() || state().spin || !unlock(state())) return;
      save();
      lobby();
    };
    $("later").focus();
  }

  function page(title: string, html: string, back: Action) {
    if (!panel.open) dialog(title, html, "shop");
    else {
      $("panelTitle").textContent = title;
      $("shopScreen").outerHTML = html;
    }
    $("backPage").onclick = back;
    $("backPage").focus({ preventScroll: true });
  }
  function lobby() {
    if (sync()) return;
    const c = state().casino;
    if (!c || c.normal) return;
    if (c.inside !== undefined) {
      delete c.inside;
      save();
    }
    page("裏カジノ", foyer(state().coins, mine), backToShop);
    for (const button of panel.querySelectorAll<HTMLButtonElement>(
      "[data-k]",
    )) {
      const k = Number(button.dataset.k);
      button.onclick = () => {
        if (sync() || !admit(state(), k)) return;
        save();
        machines();
      };
    }
  }
  // The selector owns the admission, including a reload below the entry minimum.
  function machines(replace = false) {
    if (sync()) return;
    const s = state(),
      c = s.casino;
    if (!c || c.normal || c.inside === undefined) return;
    const k = c.inside;
    if (checkFloor(c, k)) save();
    const f = replace ? null : c.floors[k];
    page("台選び", hall(s.coins, k, f, selected[k]), lobby);
    const root = $("shopScreen");
    if (!f) {
      const active = () =>
        panel.open && root.isConnected && state() === s && c.inside === k;
      void historyForVisit(active).then((fresh) => {
        if (!fresh || !active() || sync()) return;
        c.floors[k] = fresh;
        selected[k] = 0;
        save();
        machines();
      });
      return;
    }
    function choose(i: number) {
      if (sync()) return;
      const next = sit(s, i);
      if (!next) {
        save();
        machines();
        return;
      }
      selected[k] = i;
      host.change(next);
      panel.close();
    }
    root.onclick = (e) => {
      if (!(e.target instanceof Element)) return;
      const button = e.target.closest("button");
      if (!button || !root.isConnected) return;
      const { seat, resume } = button.dataset;
      if (seat !== undefined) {
        selected[k] = Number(seat);
        machines();
        panel
          .querySelector<HTMLElement>('[data-seat="' + seat + '"]')
          ?.focus({ preventScroll: true });
      } else if (button.id === "sit") choose(selected[k]);
      else if (resume !== undefined) choose(Number(resume));
      else if (button.classList.contains("reopen")) machines(true);
    };
  }
  function leaveSeat() {
    if (sync()) return;
    const s = state();
    if (!s.casino?.normal || s.spin) return;
    selected[s.casino.inside!] = s.casino.seat!;
    const normal = leave(s);
    if (!normal) return;
    host.change(normal);
    machines();
  }

  function paint() {
    const s = state(),
      c = s.casino;
    const key = $("seatSelect");
    const rate = rateOf(s);
    key.hidden = rate === 1;
    key.disabled = !!s.spin;
    const tag = $("rateTag");
    if (rate === 1) tag.hidden = true;
    else if (tag.dataset.rate !== String(rate) || tag.hidden) {
      tag.dataset.rate = String(rate);
      tag.innerHTML = `<img src="${asset("assets/casino/rate-" + rate + ".svg")}" alt="レート ×${rate}">`;
      tag.hidden = false;
    }
    if (finishTimer !== undefined || !c?.normal || !finished(s) || panel.open)
      return;
    finishTimer = window.setTimeout(() => {
      finishTimer = undefined;
      if (!panel.open && finished(state())) leaveSeat();
    }, 550);
  }
  $("seatSelect").onclick = leaveSeat;
  function shortage() {
    if (panel.open || finished(state())) return;
    dialog(
      "メダルが足りません",
      `<p>次のゲームを始められません。台の進行は保存されます。</p>
      <button id="pauseSeat" class="primary">台選びに戻る</button>`,
    );
    $("pauseSeat").onclick = () => openFromIntro(leaveSeat);
  }

  function calendar() {
    clearTimeout(timer);
    const now = new Date();
    const midnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
    );
    timer = window.setTimeout(calendar, midnight.getTime() - now.getTime());
    const c = state().casino;
    if (!c || sync()) return;
    let redraw = false,
      changed = false;
    for (const k of floors.keys()) {
      if (!checkFloor(c, k)) continue;
      changed = true;
      if (c.inside === k) redraw = true;
    }
    if (changed) save();
    if (redraw && panel.open) machines();
  }
  function restore() {
    const c = state().casino;
    if (c && !c.normal && c.inside !== undefined) machines();
    calendar();
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) calendar();
  });
  window.addEventListener("pageshow", calendar);
  document.addEventListener(
    "keydown",
    (e) => {
      if (
        e.key !== "Escape" ||
        !panel.open ||
        !panel.querySelector("#backPage, #later")
      )
        return;
      e.preventDefault();
      element("#backPage, #later", panel).click();
    },
    true,
  );
  function enter() {
    mine = false;
    if (state().casino?.inside === undefined) lobby();
    else machines();
  }
  return { shop, enter, paint, restore, shortage };
}
