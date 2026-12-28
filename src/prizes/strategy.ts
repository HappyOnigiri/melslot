import { $, element } from "../dom.ts";
import { asset } from "../files.ts";
import { curtains, curtainIds, premieres, premiereIds } from "../premiere.ts";

const art = { ...premieres, ...curtains };
type Id = keyof typeof art;
const ids = [...premiereIds, ...curtainIds];
const settings = [1, 2, 3, 4, 5, 6] as const;
// Percentages in setting order, checked against the draws in prizes.test.ts.
export const rates: Record<Id | "bonus" | "end", readonly number[]> = {
  bonus: [47, 46, 45, 40, 37, 34],
  mel: [35, 15, 35, 15, 35, 15],
  nagi: [15, 35, 15, 35, 15, 35],
  studio: [2, 2.5, 3, 5, 6, 7],
  plush: [0.8, 1.2, 1.5, 3, 4, 5],
  dream: [0.2, 0.3, 0.5, 2, 3, 4],
  end: [100, 100, 100, 94, 91, 88],
  parade: [0, 0, 0, 6, 6, 6],
  toys: [0, 0, 0, 0, 3, 3],
  chalk: [0, 0, 0, 0, 0, 3],
};
const groups = [
  {
    title: "ボーナス確定",
    pictures: premiereIds,
    scope:
      "通常の LIVE JUDGE に進む告知1回あたり。プロローグBONUS、DUAL DRIVE、中段チェリーの告知は集計対象外。",
  },
  {
    title: "ライブ終演",
    pictures: curtainIds,
    scope:
      "ライブ終演1回あたり。初回ST終了・和楽器セッション失敗を含む。各ボーナスの終了時は対象外。",
  },
];
const firstTable = ids.length + 1;
const last = firstTable + 1;

function table(columns: (keyof typeof rates)[]) {
  const labels = columns.map(
    (id) =>
      `<th>${id === "bonus" || id === "end" ? "通常" : art[id].title}</th>`,
  );
  const rows = settings.map(
    (s) =>
      `<tr><th>${s}</th>${columns.map((id) => `<td>${rates[id][s - 1]}%</td>`).join("")}</tr>`,
  );
  return `<table><thead><tr><th>設定</th>${labels.join("")}</tr></thead><tbody>${rows.join("")}</tbody></table>`;
}
function link(g: number) {
  return `<button data-page="${firstTable + g}">${groups[g].title}の出現率<small>一覧　›</small></button>`;
}
function contents() {
  return (
    `<div class="spread">設定1〜6　設定示唆イラスト全8枚<strong>非公式攻略情報</strong>
 <img src="${asset("assets/live-snapshot.webp")}" alt=""></div>` +
    groups
      .map(
        ({ title: heading, pictures }, g) =>
          `<h3>${heading}</h3>${link(g)}` +
          pictures
            .map((id) => {
              const { title, hint, art: path } = art[id];
              return `<button data-page="${ids.indexOf(id) + 1}"><img alt="" src="${asset(path + ".webp")}">${title}<small>${hint}　›</small></button>`;
            })
            .join(""),
      )
      .join("")
  );
}
function body(n: number) {
  if (!n) return contents();
  const id = ids[n - 1];
  const g = n >= firstTable ? n - firstTable : Number(n > premiereIds.length);
  const { title, scope } = groups[g];
  const ribbon = (text: string) =>
    `<div class="ribbon ${g ? "green" : ""}">${text}</div>`;
  if (id) {
    const pic = art[id];
    return `${ribbon(title + "　／　" + pic.hint)}<h2>${pic.title}</h2>
 <button class="hero" aria-label="拡大"><img src="${asset(pic.art + ".webp")}" alt="${pic.title}"><span>拡大</span></button>
 <h3>設定別出現率</h3><table><thead><tr>${settings.map((s) => `<th>設定${s}</th>`).join("")}</tr></thead>
 <tbody><tr>${rates[id].map((p) => `<td>${p}%</td>`).join("")}</tr></tbody></table><p>${scope}</p>`;
  }
  return (
    `${ribbon("設定別出現率　／　設定1〜6")}<h2>${title}</h2><p>${scope}</p>` +
    (g
      ? table(["end", ...curtainIds]) +
        "<p>通常欄は「帰り道」「記念写真」「夜明け」の合計。</p>"
      : "<h3>通常絵・奇数／偶数設定示唆</h3>" +
        table(["bonus", "mel", "nagi"]) +
        "<h3>高設定示唆</h3>" +
        table(["studio", "plush", "dream"])) +
    link(1 - g)
  );
}

export function readStrategy(popup: HTMLDialogElement) {
  popup.className = "reader strategy";
  popup.innerHTML = `<div class="book-bar">
   <button id="readClose">‹ 戻る</button><h2 id="prizeTitle">非公式攻略情報</h2><button id="contents">目次</button></div>
 <article tabindex="0"></article>
 <footer><button id="prevPage">‹ 前へ</button><output></output><button id="nextPage">次へ ›</button></footer>
 <dialog class="full-picture" aria-label="イラスト拡大"><button>閉じる</button></dialog>`;
  const article = element("article", popup);
  const zoom = element(HTMLDialogElement, "#prizePopup .full-picture");
  zoom.onclick = () => zoom.close();
  zoom.onkeydown = (e) => e.stopPropagation();
  const prev = element(HTMLButtonElement, "#prevPage"),
    next = element(HTMLButtonElement, "#nextPage");
  function show(n: number) {
    article.innerHTML = body(n);
    article.scrollTop = 0;
    element("output", popup).textContent = `${n + 1} / ${last + 1}`;
    prev.disabled = n === 0;
    next.disabled = n === last;
    prev.onclick = () => show(n - 1);
    next.onclick = () => show(n + 1);
    for (const button of article.querySelectorAll<HTMLButtonElement>(
      "button[data-page]",
    ))
      button.onclick = () => show(Number(button.dataset.page));
    const hero = article.querySelector<HTMLButtonElement>(".hero");
    if (hero)
      hero.onclick = () => {
        zoom.querySelector("img")?.remove();
        const image = element("img", hero);
        zoom.style.setProperty("--picture-limit", image.clientWidth * 2 + "px");
        zoom.prepend(image.cloneNode());
        zoom.showModal();
      };
    article.focus({ preventScroll: true });
  }
  $("readClose").onclick = () => popup.close();
  $("contents").onclick = () => show(0);
  if (!popup.open) popup.showModal();
  show(0);
}
