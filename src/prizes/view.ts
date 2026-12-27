import { asset } from "../files.ts";
import { product } from "./art.ts";
import {
  isFigureOrPlush,
  isReadable,
  prizeById,
  type Prize,
} from "./catalog.ts";
import {
  placed,
  positions,
  suggestedSlot,
  type Display,
  type Slot,
} from "./collection.ts";
import { icon, coin } from "./icons.ts";

export const number = (n: number) => n.toLocaleString("ja-JP");
const price = (item: Prize) =>
  item.kind === "pass"
    ? '<span class="price">メダル不要</span>'
    : `<span class="price">${coin}<b>${number(item.cost)}</b>枚</span>`;
const place = {
  figure: "筐体に飾るフィギュア",
  ticket: "ふしぎな品",
  pass: "コンプリート特典",
  photo: "持ちものから見られる写真",
  book: "持ちものから読める資料",
  plush: "ボタン奥のぬいぐるみ",
  badge: "下部パネルの缶バッジ",
  panel: "下部パネルの絵柄",
};
export const side: Record<Slot, string> = {
  badge: "左",
  badgeRight: "右",
  plush: "左",
  plushRight: "右",
  front: "筐体の前面",
  panel: "",
};

export function clerk() {
  return `<div class="banner">
        <img src="${asset("assets/prizes/clerk.webp")}" alt="景品を案内するめるちゃも店員">
        <div class="bubble"><span class="name-tag">${icon("note")}めるちゃも</span><span id="greeting"></span></div>
      </div>`;
}

export const saveWarning =
  '<span id="shopWarning" role="alert">保存できません。変更はこの画面でのみ有効です。</span>';

export function layout() {
  return `<section id="shopScreen" aria-label="景品交換所">
    <div class="bar">
      ${icon("store")}<h2>景品交換所</h2>
      <span class="medal-balance" aria-live="polite" aria-atomic="true"><span>所持メダル</span> <b id="funds"></b> 枚</span>
      ${saveWarning}
    </div>
    <div id="market">
      ${clerk()}
      <div class="shelf">
        <div class="stock-heading">
          <h2 id="shelfTitle"></h2><span id="shelfHint"></span><span id="purchaseNews" role="status"></span>
        </div>
        <section id="catalog" aria-labelledby="shelfTitle"></section>
      </div>
    </div>
    <nav class="dock" aria-label="景品交換所のメニュー">
      <button id="storefront">${icon("store")}景品一覧</button>
      <button id="inventory">${icon("bag")}持ちもの</button>
    </nav>
    <section class="showcase" id="showcase" aria-label="景品詳細" inert>
      <div class="grip"></div>
      <button id="dismiss" class="x" aria-label="景品詳細を閉じる">${icon("cross")}</button>
      <div id="prizeDetail"></div>
    </section>
    <div id="prizeNotice" role="status"></div>
    <dialog id="prizePopup" aria-labelledby="prizeTitle"></dialog>
  </section>`;
}

export function greeting(
  mine: boolean,
  count: number,
  fresh: boolean,
  readable: boolean,
) {
  if (mine) {
    if (!count) return "交換した景品は<br>ここに並ぶよ！";
    return readable
      ? "どれにする？<br>好きなものを選んでね"
      : "どれを飾ろうか？<br>着け替えは無料だよ";
  }
  if (!count) return "全部そろったね！<br>ありがとう！";
  if (count < 3) return `あと${count}点だよ！<br>ゆっくり見てね`;
  if (fresh) return "ありがとう！<br>新しい景品だよ！";
  return "いらっしゃい！<br>今日はどれにする？";
}

export function empty(mine: boolean) {
  return `<div class="empty-panel">${icon(mine ? "bag" : "done")}
    <h2>${mine ? "持ちものはまだ空です" : "すべての景品がそろいました"}</h2>
    <p>${mine ? "交換した景品はここで着け替えられます。" : "「持ちもの」から好きな景品を飾れます。"}</p>
    <button class="secondary" data-switch>${mine ? "景品を選ぶ" : "持ちものを見る"} ${icon("next")}</button>
  </div>`;
}

function status(item: Prize, current?: Slot, guided = false) {
  if (item.kind === "pass")
    return `<span class="owned equipped">${icon("done")}解放済み</span>`;
  if (item.kind === "ticket")
    return `<span class="owned">${guided ? "入場する" : "店主に見せる"}${icon("next")}</span>`;
  if (item.kind === "photo")
    return `<span class="owned">${icon("expand")}写真を見る</span>`;
  const doll = isFigureOrPlush(item);
  const label = current
    ? (side[current] ? side[current] + "に" : "") + (doll ? "設置中" : "装着中")
    : item.kind === "book"
      ? "資料を読む"
      : doll
        ? "未設置"
        : "未装着";
  return `<span class="owned ${current ? "equipped" : ""}">${icon(current ? "done" : item.kind === "book" ? "book" : "hanger")}${label}</span>`;
}

export function card(
  item: Prize,
  mine: boolean,
  coins: number,
  equipped: Display,
  arrived: boolean,
  guided = false,
) {
  const poor = !mine && coins < item.cost;
  const action =
    mine && isReadable(item)
      ? 'aria-haspopup="dialog"'
      : 'aria-expanded="false" aria-controls="showcase"';
  return `<button class="card ${item.kind}${poor ? " poor" : ""}${arrived ? " arrival" : ""}" data-tone="${item.tint}" data-item="${item.id}" ${action}>
    <span class="product">${product(item, { guided, mine })}</span>
    <span class="card-caption">
      <span class="name">${item.name}</span>
      <span class="card-info">
        ${mine ? status(item, placed(equipped, item), guided) : price(item)}
        ${poor ? '<span class="shortage">不足</span>' : ""}
        ${arrived ? '<strong class="new">新入荷</strong>' : ""}
      </span>
    </span>
    ${mine ? "" : icon("next")}
  </button>`;
}

function sideButton(
  item: Prize,
  equipped: Display,
  slot: Slot,
  current?: Slot,
) {
  const doll = item.kind === "plush";
  const other = prizeById(equipped[slot]);
  const remove = current === slot;
  const label = remove
    ? doll
      ? "しまう"
      : "取り外す"
    : current
      ? other
        ? "左右を入れ替え"
        : side[slot] + "へ移す"
      : side[slot] + (doll ? "に置く" : "に装着");
  const aria =
    other && !current
      ? ` aria-label="${label}（${other.name}と入れ替え）"`
      : "";
  const name = remove ? "unmount" : current ? "move" : "";
  return `<button class="primary ${name}" data-slot="${slot}"${aria}>${current || doll ? "" : icon("hanger")}${label}</button>`;
}

export function arrows(multiple: boolean) {
  if (!multiple) return "";
  return `<button class="step before" data-step="-1" aria-label="前の景品">${icon("next")}</button>
    <button class="step next" data-step="1" aria-label="次の景品">${icon("next")}</button>`;
}

export function description(item: Prize, mine: boolean) {
  return mine && item.kind === "photo" ? item.caption : item.desc;
}

export function detail(
  item: Prize,
  mine: boolean,
  coins: number,
  equipped: Display,
  multiple: boolean,
  guided = false,
  busy = false,
  locked = false,
) {
  const current = placed(equipped, item);
  const sided = mine && positions[item.kind].length === 2;
  const poor = item.cost > coins;
  const symbol =
    item.kind === "photo"
      ? "expand"
      : item.kind === "book"
        ? "book"
        : item.kind === "pass"
          ? "note"
          : "hanger";
  const buyLabel = locked
    ? "交換する（条件未達）"
    : poor
      ? `あと ${number(item.cost - coins)}枚必要です`
      : icon("bag") + "交換する";
  const actions = !mine
    ? `${price(item)}
    <button class="primary" id="buy" ${poor || locked ? "disabled" : ""}>${buyLabel}</button>`
    : item.kind === "pass"
      ? ""
      : item.kind === "ticket"
        ? `<button class="primary" data-enter ${busy ? "disabled" : ""}>${busy ? "遊技中" : guided ? "入場する" : "店主に見せる"}${icon("next")}</button>`
        : sided
          ? positions[item.kind]
              .map((slot) => sideButton(item, equipped, slot, current))
              .join("")
          : isReadable(item)
            ? `<button class="primary" data-read>${icon(symbol)}${item.kind === "photo" ? "写真を見る" : "資料を読む"}</button>`
            : item.kind === "figure"
              ? `<button class="primary ${current ? "unmount" : ""}" data-slot="front">${current ? "しまう" : "飾る"}</button>`
              : `<button class="primary ${current ? "unmount" : ""}" data-slot="panel">${icon("hanger")}${current ? "標準パネルに戻す" : "装着する"}</button>`;
  return `<div class="detail-head">
      <h2 aria-live="polite">${item.name}</h2>
      <div class="kind-line"><span>${icon(symbol)}${place[item.kind]}</span>${mine ? status(item, current, guided) : ""}</div>
    </div>
    <div class="theater">
      <div class="big-art ${item.kind}">${product(item, { guided, mine })}</div>${arrows(multiple)}
      <button id="expand" aria-label="景品の画像を拡大" aria-haspopup="dialog">${icon("expand")}</button>
    </div>
    <div class="description">
      <p>${description(item, mine)}</p>
      <div class="action${sided ? " badge-actions" : ""}">${actions}</div>
    </div>`;
}

function mountControl(item: Prize, equipped: Display) {
  if (!positions[item.kind].length) return "";
  const options = positions[item.kind];
  const suggested = suggestedSlot(equipped, item);
  const choices = options
    .map(
      (slot) => `<label>
    <input type="radio" name="mountAt" value="${slot}" ${slot === suggested ? "checked" : ""}><span>${side[slot]}</span>
  </label>`,
    )
    .join("");
  return `<div class="mount-line">
    <label class="check"><input id="wearNow" type="checkbox" checked>交換後すぐに${isFigureOrPlush(item) ? "飾る" : "装着する"}</label>
    ${options.length === 2 ? `<div class="mount-side" role="radiogroup" aria-label="飾る位置">${choices}</div>` : ""}
  </div>`;
}

export function hint(item: Prize, equipped: Display, slot?: Slot) {
  if (item.kind === "pass")
    return "デバッグ機能を解放します。データを完全リセットしてもパスは残ります。";
  if (item.kind === "ticket") return "交換すると「持ちもの」に追加されます。";
  if (item.kind === "photo")
    return "交換すると写真が開きます。「持ちもの」から何度でも拡大して見られます。";
  if (item.id === "strategy") return item.desc;
  if (item.kind === "book")
    return "交換すると設定画が開きます。あとで「持ちもの」から何度でも読めます。";
  if (!slot) return "持ちものに追加します。あとで好きなときに飾れます。";
  const prev = prizeById(equipped[slot]);
  const name = side[slot];
  if (prev)
    return `${name ? name + "の" : ""}「${prev.name}」と入れ替えます。外したグッズは持ちものに残ります。`;
  if (item.kind === "plush") {
    const other = prizeById(
      equipped[slot === "plush" ? "plushRight" : "plush"],
    );
    const note = other
      ? `「${other.name}」と並んで飾れます。`
      : "あとで左右を入れ替えられます。";
    return `操作パネルの${name}奥に置きます。${note}`;
  }
  if (item.kind === "figure")
    return "筐体の前面に飾ります。ぬいぐるみと一緒に飾れます。";
  if (name) return `下部パネルの${name}に付きます。あとで位置を変えられます。`;
  return "下部パネルの絵を変更します。いつでも標準の絵に戻せます。";
}

export function order(item: Prize, coins: number, equipped: Display) {
  const money = (n: number) =>
    `<span class="money"><strong>${number(n)}</strong> 枚</span>`;
  return `<div class="order-info" data-tone="${item.tint}">
      <div class="mini">${product(item)}</div>
      <div><small>${place[item.kind]}</small><h3>${item.name}</h3>${price(item)}</div>
    </div>
    <div class="receipt" ${coins >= 1000000 ? "data-long" : ""}>
      <span>所持メダル</span><span>${money(coins)} ${icon("arrow")} ${money(coins - item.cost)}</span>
    </div>
    ${mountControl(item, equipped)}
    <p class="order-hint" id="slotText" aria-live="polite"></p>
    <div class="dialog-actions"><button id="cancel" class="secondary">キャンセル</button><button id="commit" class="primary"></button></div>`;
}
