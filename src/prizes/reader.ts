import { $, element } from "../dom.ts";
import { asset } from "../files.ts";
import { icon } from "./icons.ts";
import type { Readable } from "./catalog.ts";

type Point = [number, number];
const clamp = (v: number, low: number, high: number) =>
  Math.min(high, Math.max(low, v));
const arrows: Record<string, Point> = {
  ArrowRight: [-72, 0],
  ArrowLeft: [72, 0],
  ArrowUp: [0, 72],
  ArrowDown: [0, -72],
};

// Only request the full image when its owner opens it.
export function readImage(
  popup: HTMLDialogElement,
  item: Exclude<Readable, { id: "strategy" }>,
) {
  const photo = item.kind === "photo";
  const maxZoom = photo ? 2 : 12;
  const ratio = photo ? 9 / 16 : 1940 / 3000;
  const file = photo ? item.id + "-full.webp" : "official.webp";
  const alt = photo
    ? item.caption
    : "メルとナギの基本衣装と楽器、髪飾りや演奏の設定画";
  const focus = photo
    ? ""
    : '<button data-focus="mel">メル</button><button data-focus="nagi">ナギ</button>';
  popup.className = "reader";
  popup.innerHTML = `<div class="reader-bar">${icon(photo ? "expand" : "book")}<h2 id="prizeTitle">${item.name}</h2>
      <button class="x" id="readClose" aria-label="${photo ? "写真" : "資料"}を閉じる">${icon("cross")}</button>
    </div>
    <div id="referenceView" tabindex="0" aria-label="拡大したらドラッグか矢印キーで移動できます">
      <img src="${asset("assets/prizes/" + file)}" alt="${alt}" draggable="false">
    </div>
    <div class="reader-tools">
      <div class="presets" role="group" aria-label="見る位置">
        <button data-focus="all">全体</button>${focus}
      </div>
      <span>拡大したら、ドラッグで移動できます</span>
      <div class="scale-tools">
        <button id="less" aria-label="縮小">${icon("minus")}</button>
        <output id="scaleText" aria-label="表示倍率"></output>
        <button id="more" aria-label="拡大">${icon("plus")}</button>
      </div>
    </div>`;
  const view = $("referenceView");
  const page = element("img", view);
  const presets = popup.querySelectorAll<HTMLButtonElement>("[data-focus]");
  const less = element(HTMLButtonElement, "#less");
  const more = element(HTMLButtonElement, "#more");
  let width = 0,
    height = 0,
    fit = 1,
    z = 1,
    x = 0,
    y = 0,
    area = "all";
  function paint() {
    const w = fit * z,
      h = w * ratio;
    x = w <= width ? (width - w) / 2 : clamp(x, width - w, 0);
    y = h <= height ? (height - h) / 2 : clamp(y, height - h, 0);
    page.style.width = w + "px";
    page.style.transform = `translate(${x}px,${y}px)`;
    $("scaleText").textContent = Number(z.toFixed(1)) + "倍";
    less.disabled = z <= 1;
    more.disabled = z >= maxZoom;
    view.toggleAttribute("data-zoomed", z > 1);
    for (const b of presets)
      b.setAttribute("aria-pressed", String(area === b.dataset.focus));
  }
  function frame(next: string) {
    width = view.clientWidth;
    height = view.clientHeight;
    if (!width || !height) return;
    fit = Math.min(width, height / ratio);
    area = next;
    z = area === "all" ? 1 : clamp((2 * width) / fit, 1, maxZoom);
    x = width / 2 - (area === "mel" ? 0.25 : 0.75) * fit * z;
    y = height / 2 - (603 * fit * z) / 3000;
    paint();
  }
  function zoom(
    value: number,
    px = width / 2,
    py = height / 2,
    dx = 0,
    dy = 0,
  ) {
    const next = clamp(value, 1, maxZoom);
    x = px + dx - ((px - x) * next) / z;
    y = py + dy - ((py - y) * next) / z;
    z = next;
    area = z === 1 ? "all" : "";
    paint();
  }
  $("readClose").onclick = () => popup.close();
  less.onclick = () => zoom(z / 1.5);
  more.onclick = () =>
    zoom(
      z * 1.5,
      width * (area === "mel" ? 0.33 : area === "nagi" ? 0.67 : 0.5),
      area === "mel" || area === "nagi"
        ? clamp(y + (540 * fit * z) / 3000, 0, height)
        : height / 2,
    );
  for (const button of presets)
    button.onclick = () => frame(button.dataset.focus!);
  const keys = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (Object.hasOwn(arrows, event.key)) {
      event.preventDefault();
      zoom(z, width / 2, height / 2, ...arrows[event.key]);
    }
    if (event.key === "+" || event.key === "=") zoom(z * 1.5);
    if (event.key === "-") zoom(z / 1.5);
    if (event.key === "0") frame("all");
  };
  const points = new Map<number, Point>();
  function point(e: MouseEvent): Point {
    const box = view.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  }
  view.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      zoom(z * Math.exp(-clamp(e.deltaY, -200, 200) * 0.003), ...point(e));
    },
    { passive: false },
  );
  function hands() {
    const [a, b] = points.values();
    if (!b) return [a[0], a[1], 1];
    return [
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])),
    ];
  }
  let tap: Point | undefined;
  view.onpointerdown = (e) => {
    if (e.button !== 0 || points.size >= 2) return;
    const p = point(e);
    points.set(e.pointerId, p);
    tap = points.size === 1 ? p : undefined;
    view.setPointerCapture(e.pointerId);
  };
  view.onpointermove = (e) => {
    if (!points.has(e.pointerId)) return;
    const [cx, cy, d] = hands();
    points.set(e.pointerId, point(e));
    const [nx, ny, nd] = hands();
    if (tap && Math.hypot(nx - tap[0], ny - tap[1]) > 5) tap = undefined;
    if (!tap) zoom((z * nd) / d, cx, cy, nx - cx, ny - cy);
  };
  view.onpointerup = (e) => {
    if (!points.delete(e.pointerId)) return;
    if (tap && z === 1) zoom(clamp(1200 / fit, 2, 5), ...tap);
    tap = undefined;
  };
  view.onpointercancel = view.onlostpointercapture = (e) => {
    if (points.delete(e.pointerId)) tap = undefined;
  };
  const resize = new ResizeObserver(() => {
    if (
      popup.open &&
      (view.clientWidth !== width || view.clientHeight !== height)
    )
      frame(area || "all");
  });
  popup.addEventListener("keydown", keys);
  popup.addEventListener(
    "close",
    () => {
      resize.disconnect();
      popup.removeEventListener("keydown", keys);
    },
    { once: true },
  );
  if (!popup.open) popup.showModal();
  $("readClose").focus({ preventScroll: true });
  frame("all");
  resize.observe(view);
}
