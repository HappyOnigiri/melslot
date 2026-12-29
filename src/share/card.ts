import { sheetFace } from "../expression.ts";
import { pictureFile, scenePicture } from "../scene-loading.ts";
import { format, signed, type Score } from "./score.ts";

type Picture = HTMLImageElement | ImageBitmap;

// Decoding an <img> alone still lets Chrome decode WebP again at PNG export.
async function picture(path: string): Promise<Picture> {
  try {
    return await createImageBitmap(await pictureFile(path, "high"));
  } catch {
    const image = scenePicture(path);
    await image.decode();
    return image;
  }
}

// Both sizes use the same design. Only the full preview needs a PNG.
export async function card(score: Score, thumbnail = false) {
  const logo = scenePicture("assets/loading-logo.svg");
  const { player, mood } = score.line;
  const [snapshot, face] = await Promise.all([
    picture("assets/live-snapshot.webp"),
    picture("assets/" + sheetFace(player, mood).art + ".webp"),
    logo.decode(),
    document.fonts.ready,
  ]);
  try {
    return draw(score, thumbnail, logo, snapshot, face);
  } finally {
    if ("close" in snapshot) snapshot.close();
    if ("close" in face) face.close();
  }
}

function draw(
  score: Score,
  thumbnail: boolean,
  logo: HTMLImageElement,
  snapshot: Picture,
  face: Picture,
) {
  const { player, mood, text } = score.line;
  const cv = document.createElement("canvas");
  cv.width = thumbnail ? 320 : 1200;
  cv.height = thumbnail ? 180 : 675;
  const c = cv.getContext("2d")!;
  const ratio = cv.width / 1200;
  c.scale(ratio, ratio);
  const box = (
    x: number,
    y: number,
    w: number,
    h: number,
    col: string | CanvasGradient,
    r = 0,
  ) => {
    c.fillStyle = col;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  };
  const dot = (
    x: number,
    y: number,
    r: number,
    col: string | CanvasGradient,
  ) => {
    c.fillStyle = col;
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fill();
  };
  const txt = (
    s: string,
    x: number,
    y: number,
    size: number,
    col = "white",
    weight = 850,
    align: CanvasTextAlign = "left",
    font = '"Melslot Sans",sans-serif',
  ) => {
    c.font = weight + " " + size + "px " + font;
    c.textAlign = align;
    c.fillStyle = col;
    c.fillText(s, x, y);
  };
  const pic = (
    im: Picture,
    x: number,
    y: number,
    w: number,
    h: number,
    anchor = 0.5,
    vert = 0.5,
  ) => {
    const scale = Math.max(w / im.width, h / im.height);
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    c.drawImage(
      im,
      x - (im.width * scale - w) * anchor,
      y - (im.height * scale - h) * vert,
      im.width * scale,
      im.height * scale,
    );
    c.restore();
  };
  const fade = (
    x: number,
    y: number,
    x2: number,
    y2: number,
    a: string,
    b: string,
  ) => {
    const g = c.createLinearGradient(x, y, x2, y2);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    return g;
  };
  const brand = (x: number, y: number, w: number) =>
    c.drawImage(logo, x, y, w, (w * 2080) / 7400);
  const line = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    col: string,
    w: number,
  ) => {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
  };

  const { net, games, stats, moon } = score,
    amount = signed(net);
  const wide = Math.abs(net) >= 1000000 || games >= 1000000,
    ink = net < 0 ? "#ffacbf" : "#67ffe3";
  box(0, 0, 1200, 675, "#0f1129");
  if (wide) {
    pic(snapshot, 336, 0, 864, 500, 1);
    box(334, 0, 550, 500, fade(335, 0, 882, 0, "#0f1129", "#0f112900"));
    box(0, 0, 830, 500, fade(683, 0, 830, 0, "#0f1129e6", "#0f112900"));
  } else {
    pic(snapshot, 0, -46, 1200, 675);
    box(0, 0, 670, 675, fade(0, 0, 670, 0, "#0c1027e6", "#20102e00"));
  }
  brand(49, 31, 330);
  txt("累計収支", 53, wide ? 216 : 202, 50, "#fff", 850);
  const numberFont = "Arial,sans-serif";
  c.font = "900 150px " + numberFont;
  const size = Math.min(
    150,
    Math.floor((150 * (wide ? 650 : 370)) / c.measureText(amount).width),
  );
  txt(amount, 43, wide ? 335 : 342, size, ink, 900, "left", numberFont);
  const right = 43 + c.measureText(amount).width;
  txt(
    "枚",
    right + 14,
    wide ? 331 : 335,
    Math.min(61, Math.round(size * 0.55)),
    ink,
  );
  const spins = format(games) + " G";
  txt("総回転数", 54, 440, 39, "#dedbf7", 680);
  c.font = '820 54px "Melslot Sans",sans-serif';
  const gameSize = Math.min(
    54,
    Math.floor((54 * 276) / c.measureText(spins).width),
  );
  txt(spins, 240, 442, gameSize, "white", 820);
  box(0, 494, 1200, 181, "#100e28f5");
  box(0, 494, 1200, 3, "#ffffff47");
  if (moon) {
    c.save();
    c.translate(1136, 63);
    c.shadowColor = "#0a082766";
    c.shadowBlur = 10 * ratio;
    c.shadowOffsetY = 3 * ratio;
    dot(0, 0, 44, "#ffe6a4");
    c.shadowColor = "transparent";
    dot(0, 0, 41, fade(-23, -36, 18, 40, "#43376e", "#1b163d"));
    c.fillStyle = fade(-12, -27, 10, 28, "#fff7c9", "#ffbf48");
    c.beginPath();
    c.moveTo(1, -28);
    c.bezierCurveTo(-34, -27, -38, 18, -9, 27);
    c.bezierCurveTo(8, 33, 24, 22, 28, 7);
    c.bezierCurveTo(5, 20, -15, -9, 1, -28);
    c.fill();
    c.fillStyle = "#fff6ca";
    c.beginPath();
    c.moveTo(16, -25);
    c.quadraticCurveTo(17, -15, 26, -14);
    c.quadraticCurveTo(17, -13, 16, -3);
    c.quadraticCurveTo(15, -13, 6, -14);
    c.quadraticCurveTo(15, -15, 16, -25);
    c.fill();
    c.restore();
  }
  stats.forEach(([label, value, of], j) => {
    const pos = 200 + 400 * j;
    if (j) line(j * 400, 537, j * 400, 632, "#ffffff3d", 2);
    txt(label, pos, 558, 34, "#d6d2f2", 680, "center");
    c.font = '850 54px "Melslot Sans",sans-serif';
    const countWidth = c.measureText(String(value)).width;
    c.font = '660 40px "Melslot Sans",sans-serif';
    const start = pos - (countWidth + 9 + c.measureText(of).width) / 2;
    txt(String(value), start, 630, 54, "white", 850);
    txt(of, start + countWidth + 9, 628, 40, "#eeecff", 660);
  });
  const hue = player === "N" ? "#6375e8" : "#da406b";
  c.save();
  c.shadowColor = "#0a092c7a";
  c.shadowBlur = 18 * ratio;
  c.shadowOffsetY = 4 * ratio;
  box(575, 387, 597, 94, hue, 35);
  c.restore();
  box(580, 392, 587, 84, "#fffeff", 30);
  dot(604, 430, 59, hue);
  dot(604, 430, 54, "white");
  c.save();
  c.beginPath();
  c.arc(604, 430, 50, 0, Math.PI * 2);
  c.clip();
  const crop = sheetFace(player, mood);
  c.drawImage(
    face,
    554 + crop.left,
    380 + crop.top,
    crop.width,
    (crop.width * face.height) / face.width,
  );
  c.restore();
  box(561, 454, 86, 32, hue, 16);
  txt(score.name, 604, 479, 25, "white", 850, "center");
  c.font = '850 42px "Melslot Sans",sans-serif';
  const fontSize = Math.min(
    42,
    Math.floor((42 * 479) / c.measureText(text).width),
  );
  const lines = fontSize < 33 ? wrap(text) : [text];
  const lineSize =
    lines.length === 1
      ? fontSize
      : Math.min(
          36,
          Math.floor(
            (42 * 475) / Math.max(...lines.map((t) => c.measureText(t).width)),
          ),
        );
  lines.forEach((t, i) =>
    txt(
      t,
      909,
      434 + lineSize * 0.35 + (i - (lines.length - 1) / 2) * 38,
      lineSize,
      "#191933",
      850,
      "center",
    ),
  );
  return cv;
}

// Prefer a pause near the midpoint, without starting a line on punctuation.
function wrap(text: string) {
  const mid = Math.ceil(text.length / 2);
  let cut = mid,
    best = -Infinity;
  for (let i = 3; i < text.length - 2; i++) {
    if ("、。！？ーっぁぃぅぇぉゃゅょ…".includes(text[i])) continue;
    const pause = "、！。？　 ".includes(text[i - 1])
      ? 9
      : "がはにのてをもでとら".includes(text[i - 1])
        ? 3
        : 0;
    const value = pause - 3 * Math.abs(i - mid);
    if (value > best) {
      cut = i;
      best = value;
    }
  }
  return [text.slice(0, cut).trim(), text.slice(cut).trim()];
}
