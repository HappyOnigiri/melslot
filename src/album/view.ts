import { $, element, type Action } from "../dom.ts";
import type { GameState } from "../engine/types.ts";
import { asset } from "../files.ts";
import { chapters } from "./chapters.ts";
import { photos, type Photo } from "./catalog.ts";
import { progress, unlocked } from "./progress.ts";
import "./album.css";

const lock =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 018 0v3M12 15v2"/></svg>';
const camera =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/></svg>';
export function markUnread(s: GameState) {
  const count = s.album?.unread.length ?? 0;
  const key = $("album");
  key.toggleAttribute("data-new", count > 0);
  key.setAttribute(
    "aria-label",
    count ? "実績アルバム（新着" + count + "件）" : "実績アルバム",
  );
}
function entry(s: GameState, id: number) {
  const photo = photos.get(id)!;
  const open = unlocked(s, id);
  const fresh = s.album?.unread.includes(id);
  const pair = !open && progress(s, id);
  const picture = open
    ? '<img loading="lazy" alt="" src="' + photo.image + '">'
    : lock;
  return `<button type="button" class="album-row" data-photo="${id}" ${open ? "" : "disabled"}>
   <span class="album-thumb">${picture}${fresh ? "<em>新着</em>" : ""}</span>
   <span><b>${photo.title}</b><small>${photo.goal}</small>
   ${pair ? `<small>${pair[0]} / ${pair[1]} 種類</small><progress value="${pair[0]}" max="${pair[1]}"></progress>` : ""}</span>
   ${open ? '<i aria-hidden="true">›</i>' : ""}</button>`;
}
function detail(p: Photo) {
  const face = asset("assets/faces-" + (p.who === "める" ? "m" : "n") + ".jpg");
  const pos =
    ((p.face % 4) * 100) / 3 + "% " + Math.floor(p.face / 4) * 50 + "%";
  return `<div class="photo-paper">
 <button type="button" id="hidePhoto" aria-label="詳細を閉じる">×</button>
 <button type="button" id="zoomPhoto" aria-label="写真を拡大"><img src="${p.image}" alt="${p.title}"></button>
 <h3 id="photoTitle">${p.title}</h3><p>${p.goal}</p>
 <div class="photo-memory" data-author="${p.who}">
 <span style="background-image:url('${face}');background-position:${pos}"></span>
 <div><b>${p.who}</b><p>${p.memory}</p></div></div></div>`;
}
export function showAlbum(
  s: GameState,
  show: (html: string) => void,
  save: Action,
  sync: () => boolean,
  focus?: number,
) {
  const count = s.album?.unlocked.length ?? 0,
    total = photos.size;
  const labels = [
    "すべて " + total,
    "解除済み " + count,
    "未解除 " + (total - count),
  ];
  show(`<div id="albumScroll">
 <div class="album-cover"><b>${camera}集めた写真</b><div><strong>${count}</strong> / ${total} 枚</div></div>
 <div id="albumFilters">${labels.map((text, i) => `<button type="button" data-filter="${i}" aria-pressed="${!i}">${text}</button>`).join("")}</div>
 <div id="albumList"></div></div>
 <div id="photoSheet" role="dialog" aria-modal="true" aria-labelledby="photoTitle" hidden></div>`);
  const panel = $("panel");
  if (!panel.open || panel.dataset.page !== "album") return;
  const list = $("albumList"),
    scroll = $("albumScroll"),
    sheet = $("photoSheet");
  const draw = (filter: number) => {
    list.innerHTML =
      chapters
        .map(({ title, ids }, i) => {
          const visible = ids.filter(
            (id) => !filter || unlocked(s, id) === (filter === 1),
          );
          if (!visible.length) return "";
          const got = ids.filter((id) => unlocked(s, id)).length;
          return `<section class="album-group" style="--tone:${["#bc4068", "#744bbb", "#236f99", "#a85418"][i % 4]}">
   <h3>${camera}${title}<span></span>${got} / ${ids.length}</h3>${visible.map((id) => entry(s, id)).join("")}</section>`;
        })
        .join("") ||
      '<p class="album-empty">' +
        (count
          ? "すべての写真がそろいました！"
          : "実績を解除すると、ここに写真が並びます。") +
        "</p>";
  };
  draw(0);
  for (const button of $("albumFilters").querySelectorAll("button")) {
    button.onclick = () => {
      for (const other of $("albumFilters").querySelectorAll("button"))
        other.setAttribute("aria-pressed", String(other === button));
      draw(Number(button.dataset.filter));
      scroll.scrollTop = Math.min(
        scroll.scrollTop,
        element(".album-cover").offsetHeight,
      );
    };
  }
  if (focus)
    element('[data-photo="' + focus + '"]', list).scrollIntoView({
      block: "center",
    });
  list.onclick = (event) => {
    const row =
      event.target instanceof Element &&
      event.target.closest<HTMLButtonElement>("[data-photo]");
    if (!row || row.disabled || sync()) return;
    const id = Number(row.dataset.photo);
    if (!unlocked(s, id)) return;
    if (s.album?.unread.includes(id)) {
      s.album.unread = s.album.unread.filter((n) => n !== id);
      row.querySelector("em")?.remove();
      markUnread(s);
      save();
    }
    sheet.innerHTML = detail(photos.get(id)!);
    scroll.inert = $("ok").inert = true;
    sheet.hidden = false;
    const zoom = $("zoomPhoto"),
      close = $("hidePhoto");
    const enlarge = (on: boolean) => {
      sheet.toggleAttribute("data-zoom", on);
      zoom.setAttribute("aria-label", on ? "写真を縮小" : "写真を拡大");
    };
    const dismiss = () => {
      if (sheet.hasAttribute("data-zoom")) return enlarge(false);
      sheet.hidden = true;
      sheet.replaceChildren();
      scroll.inert = $("ok").inert = false;
      row.focus({ preventScroll: true });
    };
    zoom.onclick = () => {
      enlarge(!sheet.hasAttribute("data-zoom"));
      zoom.focus({ preventScroll: true });
    };
    close.onclick = dismiss;
    sheet.onclick = (e) => {
      if (e.target === sheet) dismiss();
    };
    sheet.onkeydown = (e) => {
      if (e.key === "Tab") {
        e.preventDefault();
        (document.activeElement === zoom ? close : zoom).focus();
      }
    };
    close.focus({ preventScroll: true });
  };
}
