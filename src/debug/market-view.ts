import { floors, limit, type Floor } from "../casino/rules.ts";
import type { installCasino } from "../casino/screen.ts";
import { $, element, type Action } from "../dom.ts";
import type { GameState } from "../engine/types.ts";
import { prizes } from "../prizes/catalog.ts";
import { number } from "../prizes/view.ts";
import {
  balance,
  enterCasino,
  floorInfo,
  fullAccess,
  presets,
  setPrizes,
  stageTurnover,
  ticket,
  type Preset,
} from "./market.ts";
import { segment, segments } from "./segments.ts";

export interface MarketHost {
  state: () => GameState;
  market: () => Pick<ReturnType<typeof installCasino>, "shop" | "enter"> & {
    sync: () => boolean;
    saveCollection: () => Promise<boolean>;
  };
  save: Action;
  update: Action;
}

const key = (id: string, label: string) =>
  `<button type="button" class="debug-key" id="${id}">${label}</button>`;
const preset = (id: Preset) => key("stock-" + id, presets[id]);
const pair = (first: string, second: string) =>
  `<div class="market-pair">${first}${second}</div>`;

const busyNote = (id: string) =>
  `<p id="${id}" role="status" hidden>オート・回転・演出の終了後に変更できます。</p>`;

export function walletSection() {
  return `<section id="debugBalance"><div class="debug-heading"><h3>所持メダル</h3><span id="currentMedals"></span></div>
    <form id="debugWallet"><input id="walletAmount" inputmode="numeric" autocomplete="off" aria-label="変更後の所持メダル" placeholder="枚数を入力">
      <button class="debug-key">変更</button></form>
    <div class="wallet-presets">${[0, ticket.cost, fullAccess, 10000000]
      .map(
        (n) =>
          `<button class="debug-key" type="button" data-wallet="${n}">${n ? n / 10000 + "万" : "0枚"}</button>`,
      )
      .join("")}</div>
    <div class="debug-notice">
      <p id="walletError" hidden>0〜999,999,999,999の整数を入力してください。</p>
      ${busyNote("walletBusy")}
    </div></section>`;
}

export function marketPane() {
  return `<div class="debug-notice">
      ${busyNote("marketBusy")}
      <p>変更はローカル版に保存されます。</p>
    </div>
    <section id="debugStock"><div class="debug-heading"><h3>景品交換所</h3><span id="stockCount"></span></div>
    ${pair(preset("all"), preset("reset"))}
    <h3>怪しいチケット</h3>${pair(preset("before"), preset("ready"))}
    <p>チケット購入後にブラックへ入れるまで、足りない分を補います。</p>
    <div id="replaceStock" hidden><p id="stockPrompt"></p>
    ${pair(key("keepStock", "やめる"), key("applyStock", "置き換える"))}</div></section>
    <section><div class="debug-heading"><h3>裏カジノ</h3><span id="casinoProgress"></span></div>
    ${segments(
      "debugFloor",
      "対象フロア",
      floors.map(({ name }, k) => [k, name] as const),
    )}
    ${pair(key("directLobby", "フロア選択へ"), key("directHall", "台選びへ"))}
    <p id="entryNote"></p>
    ${pair(key("forceMidnight", "0時を再現"), key("nearTurnover", "残り1Gにする"))}
    <p id="turnoverNote"></p>
    <button class="debug-key debug-wide" type="button" id="showSettings" aria-expanded="false" aria-controls="seatSettings">設定を表示</button>
    <div id="seatSettings" hidden></div></section>`;
}

export function setupMarket(host: MarketHost, settle: Action, close: Action) {
  const pane = $("debug-market");
  const wallet = $("debugBalance");
  const field = element(HTMLInputElement, "#walletAmount");
  const submit = element(HTMLButtonElement, "#debugWallet button");
  const floorSelect = segment("debugFloor");
  const confirm = $("replaceStock");
  let pending: { preset: Preset; state: GameState } | undefined;
  let revealed: Floor | undefined;
  let blocked = false;

  function commit(open?: Action) {
    cancel();
    settle();
    close();
    if (open) {
      void host.market().saveCollection();
      open();
    } else {
      host.save();
      host.update();
    }
  }

  function canEdit() {
    return (
      !blocked &&
      !host.market().sync() &&
      !host.state().spin &&
      !$("panel").open
    );
  }
  function validate() {
    const valid = balance(field.value) !== undefined;
    $("walletError").hidden = blocked || valid || !field.value;
    submit.disabled = blocked || !valid;
  }
  field.oninput = validate;
  for (const button of wallet.querySelectorAll<HTMLButtonElement>(
    "[data-wallet]",
  ))
    button.onclick = () => {
      field.value = button.dataset.wallet!;
      validate();
    };
  $("debugWallet").onsubmit = (e) => {
    e.preventDefault();
    const n = balance(field.value);
    if (n === undefined || !canEdit()) return;
    host.state().coins = n;
    field.value = "";
    commit();
  };

  function cancel() {
    pending = undefined;
    confirm.hidden = true;
  }
  function apply(id: Preset) {
    cancel();
    if (!canEdit() || !setPrizes(host.state(), id)) return;
    commit(() => host.market().shop(id === "all"));
  }
  for (const id of ["all", "reset", "before", "ready"] as const) {
    $("stock-" + id).onclick = () => {
      if (!canEdit()) return;
      if (id === "all" || !host.state().prizes?.owned.length) return apply(id);
      pending = { preset: id, state: host.state() };
      $("stockPrompt").textContent =
        `「${presets[id]}」にすると、持ちもの・飾り・交換累計と裏カジノの全台を置き換えます。`;
      confirm.hidden = false;
      $("keepStock").focus();
    };
  }
  $("keepStock").onclick = cancel;
  $("applyStock").onclick = () => {
    if (pending?.state === host.state()) apply(pending.preset);
  };

  const selected = () => Number(floorSelect.value);
  function enter(k?: number) {
    if (!canEdit() || !enterCasino(host.state(), k)) return;
    commit(host.market().enter);
  }
  $("directLobby").onclick = () => enter();
  $("directHall").onclick = () => enter(selected());
  function turnover(midnight: boolean) {
    const k = selected();
    if (!canEdit() || !stageTurnover(host.state(), k, midnight)) return;
    if (host.state().casino?.normal) commit();
    else if (enterCasino(host.state(), k)) commit(host.market().enter);
  }
  $("forceMidnight").onclick = () => turnover(true);
  $("nearTurnover").onclick = () => turnover(false);
  $("showSettings").onclick = () => {
    revealed = revealed
      ? undefined
      : (host.state().casino?.floors[selected()] ?? undefined);
    draw();
  };
  floorSelect.group.onchange = () => {
    revealed = undefined;
    draw();
  };

  function draw() {
    const s = host.state();
    const c = s.casino;
    const inside = c?.inside !== undefined;
    if (inside) floorSelect.value = c.inside!;
    const k = selected();
    const { floor, games, ready, seated } = floorInfo(s, k);
    pane.toggleAttribute("data-seated", !!seated);
    $("marketBusy").hidden = !blocked;
    $("stockCount").textContent =
      `取得済み ${s.prizes?.owned.length ?? 0}／${prizes.length}`;
    for (const id of Object.keys(presets))
      $("stock-" + id).toggleAttribute("disabled", inside || blocked);
    $("directLobby").toggleAttribute("disabled", inside || blocked);
    $("directHall").toggleAttribute("disabled", inside || blocked);
    floorSelect.group.disabled = inside;
    $("entryNote").textContent = seated
      ? `${String(c!.seat! + 1).padStart(2, "0")}番台で遊技中。景品の変更は退場後にできます。`
      : "チケットを付与します。「台選びへ」では入場に必要な不足分も補います。";
    $("casinoProgress").textContent = floor?.seats.length
      ? number(games) + "／" + number(limit) + "G"
      : floor
        ? "入れ替え済み"
        : "未入場";
    $("forceMidnight").toggleAttribute("disabled", blocked || !ready);
    $("nearTurnover").toggleAttribute(
      "disabled",
      blocked || !ready || games >= limit - 1,
    );
    $("turnoverNote").textContent = !floor?.seats.length
      ? "「台選びへ」で台を準備してください。"
      : !ready
        ? seated
          ? "入れ替え待ちです。台選びに戻るまで遊べます。"
          : "入れ替え待ちです。「台選びへ」で残りの当たりを消化してください。"
        : seated
          ? "0時を再現しても、台選びに戻るまで続けて遊べます。"
          : "0時にこの階の6台が入れ替わります。どちらも入場の不足分を補います。";
    if (!floor?.seats.length || floor !== revealed) revealed = undefined;
    const toggle = $("showSettings");
    toggle.toggleAttribute("disabled", !floor?.seats.length);
    toggle.setAttribute("aria-expanded", String(!!revealed));
    toggle.textContent = revealed ? "設定を隠す" : "設定を表示";
    const grid = $("seatSettings");
    grid.hidden = !revealed;
    grid.innerHTML =
      revealed?.seats
        .map(
          ({ setting }, i) =>
            `<div${seated && i === c?.seat ? ' aria-current="true"' : ""}><small>${String(i + 1).padStart(2, "0")}番</small><b>設定${setting}</b></div>`,
        )
        .join("") ?? "";
  }
  return (busy = blocked) => {
    blocked = busy || !!host.state().spin;
    if (pending && pending.state !== host.state()) cancel();
    if (pane.hidden || $("panel").open || blocked) {
      cancel();
      revealed = undefined;
    }
    if (!$("debug-run").hidden) {
      $("currentMedals").textContent = number(host.state().coins) + "枚";
      $("walletBusy").hidden = !blocked;
      field.disabled = blocked;
      validate();
    }
    if (!pane.hidden && !$("panel").open) draw();
  };
}
