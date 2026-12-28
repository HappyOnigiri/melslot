import { element } from "./dom.ts";

const backgrounds = {
  stars: "星座のステージ",
  sky: "雲の上のスカイライブ",
  solo: "ふたりのソロポスター",
  album: "放課後の写真帳",
  plain: "無地（濃紺）",
  white: "無地（白）",
};
const storageKey = "mel.cabinetBackground";
const layer = document.createElement("div");
layer.id = "cabinetBackground";
layer.setAttribute("aria-hidden", "true");

function constellation(points: string) {
  const stars = points
    .split(" ")
    .map(
      (point) =>
        `<path transform="translate(${point})" d="M0 -19Q1 -1 14 0Q1 1 0 19Q-1 1 -14 0Q-1 -1 0 -19"/>`,
    );
  return (
    '<svg viewBox="-180 -180 360 360">' +
    `<polygon points="${points}" stroke="#bedaffad" fill="none"/>` +
    stars.join("") +
    "</svg>"
  );
}

export function installBackground() {
  const star = constellation(
    "0,-152 46,-47 165,-34 77,41 101,156 0,95 -107,143 -81,33 -165,-49 -51,-54",
  );
  const moon = constellation(
    "48,-161 -66,-118 -125,-20 -111,87 -33,149 77,144 147,76 44,85 -27,27 -34,-70",
  );
  layer.innerHTML =
    `<div>${star}<span>MEL</span><i></i><i></i></div>` +
    `<div>${moon}<span>NAGI</span><i></i><i></i></div>`;
  layer.dataset.theme = "stars";
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved && Object.hasOwn(backgrounds, saved)) layer.dataset.theme = saved;
  } catch {
    // Storage can be disabled for local files.
  }
  document.getElementById("cabinet")?.before(layer);
}

export function backgroundMenu() {
  return (
    '<label class="switch background-setting">筐体の背景<select id="backgroundChoice">' +
    Object.entries(backgrounds)
      .map(([value, name]) => `<option value="${value}">${name}</option>`)
      .join("") +
    "</select></label>"
  );
}

export function bindBackground() {
  const choice = element(HTMLSelectElement, "#backgroundChoice");
  choice.value = layer.dataset.theme ?? "stars";
  choice.onchange = () => {
    layer.dataset.theme = choice.value;
    try {
      localStorage.setItem(storageKey, choice.value);
    } catch {
      // Keep the choice for this page even without persistence.
    }
  };
}
