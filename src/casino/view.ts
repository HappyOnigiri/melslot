import { asset } from "../files.ts";
import { icon } from "../prizes/icons.ts";
import { number, saveWarning } from "../prizes/view.ts";
import { minimum, stats } from "./floors.ts";
import {
  floors,
  interval,
  limit,
  pending,
  played,
  type Floor,
  type History,
} from "./rules.ts";

const image = (name: string) => asset("assets/casino/" + name + ".webp");
const next = icon("next");
const label = (index: number) => String(index + 1).padStart(2, "0") + "番台";
const tone = (v: number) => (v > 0 ? "gain" : v < 0 ? "loss" : "");
function medals(n: number, rate: number) {
  const value = n * rate;
  return value === 0
    ? "0枚"
    : (value > 0 ? "+" : "") + number(value / 10000) + "万枚";
}

export function guide(coins: number, busy: boolean) {
  return `<section id="shopScreen" class="secretShop">
  <div class="bar">${icon("store")}<h2>景品交換所</h2>${wallet(coins)}${saveWarning}</div>
  <div id="market"><div class="guidePhoto"><img src="${image("clerk")}" alt="にやりと笑って店の奥を指すめるちゃも"></div>
  <div class="guideTalk" aria-live="polite">
    <div class="guideNews"><span class="tokenArt"><img src="${asset("assets/casino/ticket.svg")}" alt=""></span>怪しいチケットを手に入れた！</div>
    <div class="words"><span class="who">${icon("note")}めるちゃも</span><p>……へえ。それ、選んじゃうんだ。<br>ふふっ。こっち、ついてきて。</p></div>
    <div class="guideActions"><button class="secondary" id="later">あとにする</button>
      <button class="primary" id="respond" ${busy ? "disabled" : ""}>ついていく${next}</button></div>
    ${busy ? "<p>リールを止めてから、もう一度店主に話しかけてください。</p>" : ""}
  </div></div></section>`;
}

function wallet(coins: number) {
  const digits = number(coins);
  return `<span class="medal-balance"><span>所持メダル</span><b data-long style="--digits:${digits.length}">${digits}</b>枚</span>`;
}
function room(
  title: string,
  from: string,
  coins: number,
  body: string,
  extra = "",
) {
  return `<section id="shopScreen" class="casino">
    <div class="bar"><button class="back" id="backPage">${next}${from}に戻る</button><h2>${title}</h2>${wallet(coins)}${saveWarning}</div>
    <div class="room ${extra}">${body}</div></section>`;
}

function passage() {
  const edges = [
    [820, 536, 1046, 555],
    [834, 520, 1047, 537],
    [846, 508, 1048, 522],
    [856, 498, 1049, 510],
    [865, 490, 1049, 500],
  ];
  const steps = edges
    .map(
      ([x, y, u, v], k) =>
        `<path d="M${x} ${y}L${u} ${v}" stroke="#2c0710" stroke-width="${6 - 0.6 * k}"/>
     <path d="M${x} ${y - 1}L${u} ${v - 1}" stroke="#ffc373" stroke-width="${2.9 - 0.34 * k}" opacity="${0.87 - 0.12 * k}"/>`,
    )
    .join("");
  return `<svg class="stairArt" viewBox="0 0 1150 647" preserveAspectRatio="xMidYMid slice" role="img" aria-label="店主が案内する戸棚の奥の地下階段">
    <image width="1150" height="647" href="${image("stairs")}"/>${steps}</svg>`;
}

export function foyer(coins: number, mine: boolean) {
  const lock = `<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="8" width="14" height="11" rx="2"/>
    <path fill="none" stroke="currentColor" stroke-width="2.5" d="M6 9V6a4 4 0 0 1 8 0v3"/></svg>`;
  const buttons = floors
    .map(({ art, name, rate }, k) => {
      const need = minimum(k) - coins;
      const arrow =
        need > 0
          ? `<span class="shortfall">${lock}あと${number(need)}枚</span>`
          : `<span class="floorGo">${next}</span>`;
      return `<button class="pick" data-k="${k}" ${need > 0 ? "disabled" : ""}>
      <span class="view"><img alt="" src="${image(art)}"></span>
      <span class="floorInfo"><span class="floorName"><i>B${k + 1}F</i>${name}</span>
      <span class="stake"><strong>×${rate}</strong></span>
      <span class="floorMin">最低${minimum(k) / 10000}万枚</span>${arrow}</span></button>`;
    })
    .join("");
  return room(
    "裏カジノ",
    mine ? "持ちもの" : "交換所",
    coins,
    `<div class="floorScene" role="group" aria-label="フロア選択">
    <div class="stairs">${passage()}<p class="quote"><b>めるちゃも</b>…好きなフロアを選んで</p></div>${buttons}</div>
    <p class="rulesLine"><b>手打ち専用・ウェイトなし・スキル無効</b>メダルは通常と共通。フロア内では借りられません。</p>`,
    "foyer",
  );
}

function graph(d: History, bound: number, reference: number) {
  const cut = Math.ceil(reference / interval);
  const points = d.graph
    .map((n, i) => {
      const g =
        i <= cut
          ? Math.min(reference, i * interval)
          : Math.min(d.games, reference + (i - cut) * interval);
      return (
        ((200 * g) / d.games).toFixed(2) +
        "," +
        (25 - (n / bound) * 23).toFixed(2)
      );
    })
    .join(" ");
  const color = d.graph.at(-1)! >= 0 ? "#99e5ca" : "#ffadac";
  return `<div class="plot"><svg viewBox="0 0 200 50" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="tint" x2="0" y2="1"><stop stop-color="${color}" stop-opacity=".29"/>
    <stop offset="1" stop-color="${color}" stop-opacity=".04"/></linearGradient></defs>
    <path d="M0 12.5H200M0 37.5H200 M50 0V50 M100 0V50 M150 0V50" stroke="#ffefdf26" stroke-dasharray="2 3"/>
    <line x2="200" y1="25" y2="25" stroke="#ebcca998"/><polygon points="0,25 ${points} 200,25" fill="url(#tint)"/>
    <polyline fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" points="${points}"/></svg></div>`;
}

function seatPanel(f: Floor, k: number, i: number) {
  const { rate, art } = floors[k];
  const group = f.seats.map(stats);
  const rows = group
    .map((d, j) => {
      const net = d.graph.at(-1)!;
      const title = `${label(j)}、総回転数${number(d.games)}G、CZ${d.cz}回、ボーナス${d.hits}回、RUSH${d.at}回、差枚${medals(net, rate)}`;
      return `<button class="row3" data-seat="${j}" aria-pressed="${i === j}" aria-label="${title}">
      <b>${label(j).slice(0, 2)}</b><span>${number(d.games)}G</span><span>${d.cz}</span><span>${d.hits}</span><span>${d.at}</span>
      <span class="${tone(net)}">${medals(net, rate)}</span></button>`;
    })
    .join("");
  const d = group[i],
    net = d.graph.at(-1)!;
  const bound = Math.max(1, ...group.flatMap((z) => [z.high, -z.low]));
  return `<div class="seatHall">
  <div class="seatBanner"><img alt="" src="${image(art)}">
    <div class="seatRates"><div class="rateLine"><strong>×${rate}</strong></div>
      <small>毎日0時に入れ替え</small><small>上限まで<b>${number(limit - played(f))}G</b></small></div></div>
  <div class="rows3" role="group" aria-label="台選び">
    <div class="row3"><span>台</span><span>総回転数</span><span>CZ</span><span>ボーナス</span><span>RUSH</span><span>差枚</span></div>${rows}</div>
  <div class="detailGraph" aria-label="${label(i)}の差枚グラフ">
    <div class="rowHead"><div><b>${label(i)}</b><small>差枚</small><strong class="${tone(net)}">${medals(net, rate)}</strong></div>
    <button id="sit">${label(i)}に座る${next}</button></div>
    ${graph(d, bound, f.seats[i].history.games)}
    <div class="axis3"><span>0G</span><span>${number(d.games)}G</span></div>
    <div class="statPair"><span>最高差枚<b>${medals(d.high, rate)}</b></span><span>最低差枚<b>${medals(d.low, rate)}</b></span></div>
  </div></div>`;
}

const moon = `<svg viewBox="0 0 60 60" class="sealMoon" aria-hidden="true">
  <path fill="currentColor" d="M38 6a25 25 0 1 0 15 35A22 22 0 0 1 38 6Z M42 11Q43 23 53 24Q43 25 42 36Q41 25 31 24Q41 23 42 11Z"/></svg>`;
function turnover(f: Floor, k: number) {
  const waiting = f.seats.length > 0;
  const buttons = f.seats
    .map(({ game }, i) => {
      if (!game || !pending(game)) return "";
      const name =
        game.scene?.readout || game.mode === "normal"
          ? "遊技中"
          : game.mode === "cz"
            ? "CZ"
            : game.mode === "bonus" || game.judge
              ? "ボーナス"
              : "RUSH";
      return `<button data-resume="${i}"><b>${label(i)}</b><span>${name}</span><strong>再開${next}</strong></button>`;
    })
    .join("");
  const body = waiting
    ? `<p>新規の着席は終了しました。<br>残りの遊技を終えると、6台が入れ替わります。</p><div class="pendingList">${buttons}</div>`
    : `<div class="foils" aria-hidden="true">${Array.from({ length: 6 }, (_, i) => `<i style="--i:${i - 2.5}">${moon}</i>`).join("")}</div>
    <p>6台すべての設定と参考履歴を更新しました。<br>次回は <b>0時</b> または <b>10,000G</b> 到達時</p>
    <button class="reopen">新しい台を見る${next}</button>`;
  return `<div class="turnPage"><div class="turnHero"><img alt="" src="${image(floors[k].art)}"></div>
    <div class="turnBody"><div class="turnRule">${f.reason === "midnight" ? "午前0時の入れ替え" : "10,000G 到達"}</div>
    <h3>${waiting ? "入れ替え待ち" : "台を入れ替えました"}</h3>${body}</div></div>`;
}

export function hall(coins: number, k: number, f: Floor | null, i: number) {
  const title = `B${k + 1}F ${floors[k].name}`;
  const body = !f
    ? `<div class="prepare" role="status">${moon}台を準備しています…</div>`
    : f.reason
      ? turnover(f, k)
      : seatPanel(f, k, i);
  return room(title, "フロア", coins, body);
}
