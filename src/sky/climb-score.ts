import { clamp, span, mix, smooth, easeOut } from "./motion.ts";
import type { Painter, Sprite, Rgb } from "./gl.ts";
import type { World } from "./world.ts";
import type { Cue, Point } from "./climb-riders.ts";

type Pearl = {
  i: number;
  x: number;
  y: number;
  d: number;
  alpha: number;
  roll: number;
  tex: Sprite;
  depth: number;
  tailX: number;
  tailY: number;
  phase: number;
};
const layouts = [
  { first: 4, second: 6, third: 16 }, // twin rings
  { first: 6, second: 8, third: 24 }, // waves
  { first: 6, second: 9, third: 30 }, // meteors
  { first: 8, second: 10, third: 36 }, // fireworks
  { first: 8, second: 12, third: 40 }, // heart
  { first: 10, second: 12, third: 48 }, // fountains
  { first: 12, second: 16, third: 60 }, // spiral
  { first: 14, second: 18, third: 84 }, // finale
];

const tau = Math.PI * 2,
  pi = Math.PI;
const { sin, cos, floor, min, max } = Math;
const frac = (x: number) => x - floor(x);
const rnd = (n: number, s = 0) =>
  frac(sin(90.137 * n + s * 51.05 + 5.26) * 15437.128);
const fade = (t: number, b: number, e: number) => 1 - smooth(span(t, b, e - b));
const ruby: Rgb = [1.52, 0.13, 0.48],
  sapphire: Rgb = [0.12, 0.9, 1.64],
  ivory: Rgb = [1.45, 1.16, 0.6];
const side = (i: number) => (i ? 1 : -1);

// Sample equal distances along each half, so the cusp and point stay distinct.
const heart = (() => {
  const guide: { length: number; x: number; y: number }[] = [];
  let length = 0,
    prev: { x: number; y: number } | undefined;
  for (let i = 0; i <= 256; i++) {
    const a = (i * pi) / 256,
      x = sin(a) ** 3,
      y = -(13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a)) / 30;
    if (prev) length += Math.hypot((x - prev.x) * 456, (y - prev.y) * 570);
    guide.push({ length, x, y });
    prev = { x, y };
  }
  return (t: number) => {
    const d = clamp(t) * length;
    const j = max(
      1,
      guide.findIndex((p) => p.length >= d),
    );
    const a = guide[j - 1],
      b = guide[j],
      u = span(d, a.length, b.length - a.length);
    return [mix(a.x, b.x, u), mix(a.y, b.y, u)];
  };
})();
function frame(f: number) {
  // Rounded bottom corners, with an open top in front of the score.
  const p = clamp(f) * 1190;
  if (p < 389) return [601, 164 + p];
  if (p < 562) {
    const a = ((p - 389) * pi) / 346;
    return [491 + 110 * cos(a), 553 + 110 * sin(a)];
  }
  return [491 - ((p - 562) * 491) / 628, 663];
}

export function createScore(
  world: World,
  notes: Sprite[][],
  drawQuad: Painter["draw"],
) {
  const {
    shapes: { glow, core, star },
  } = world;
  const layer: Pearl[] = [];
  let clock = 0,
    k = 1,
    layout = layouts[0],
    ox = 0,
    oy = 0,
    award = false;
  function pearl(
    i: number,
    x: number,
    y: number,
    d: number,
    alpha: number,
    a: number,
    seed: number,
    depth = 0,
    tailX = 0,
    tailY = 0,
  ) {
    if (
      !(alpha > 0.012 && d > 9) ||
      x < -d * 0.55 ||
      x > 1280 + d * 0.55 ||
      y < -d * 0.55 ||
      y > 720 + d * 0.55
    )
      return;
    // Keep the game title, LAST, TOTAL and active award clear. Silhouettes occlude this layer.
    const top = y - d * 0.34;
    alpha *= smooth(span(top, x < 515 ? 106 : x > 790 ? 117 : 16, 53));
    if (award && x > 515 && x < 1257 && y > 307 && y < 591) {
      const pad = min(x - 515, 1257 - x, y - 307, 591 - y);
      alpha *= 1 - 0.83 * smooth(span(pad, 0, 30));
    }
    if (alpha < 0.024) return;
    const phase = seed * 3.73 + clock * 5.7,
      roll = a - 0.1 + 0.17 * sin(phase);
    const tex = notes[i][Math.round(8 + 7.9 * sin(phase + 0.5))];
    layer.push({ i, x, y, d, alpha, roll, tex, depth, tailX, tailY, phase });
  }
  function draw() {
    // Three passes keep texture changes independent of the number of flying notes.
    layer.sort((a, b) => a.depth - b.depth);
    for (const m of layer) {
      const { x, y, d, alpha, i, tailX, tailY } = m;
      const c = i ? sapphire : ruby;
      const size = d * 2.32;
      drawQuad(glow, {
        x,
        y,
        width: size,
        height: size,
        tint: c,
        alpha: 0.35 * alpha,
        add: 1,
      });
      const n = k === 4 ? 13 : 7;
      if (tailX || tailY)
        for (let v = 1; v <= n; v++) {
          const q = v / n,
            sz = d * (0.067 + 0.19 * (1 - q));
          const px = x + q * tailX + 3.7 * sin(11 * q + m.phase),
            py = y + q * tailY + 4 * cos(19 * q + m.phase);
          drawQuad(core, {
            x: px,
            y: py,
            width: sz,
            height: sz,
            tint: v % 3 ? c : ivory,
            alpha: alpha * (1 - q * 0.69),
            add: 1,
          });
          if (v % 4 === 1)
            drawQuad(glow, {
              x: px,
              y: py,
              width: sz * 5,
              height: sz * 5,
              tint: c,
              alpha: alpha * (1 - q * 0.83) * 0.37,
              add: 1,
            });
        }
    }
    for (const m of layer) {
      const { x, y, d, alpha, tex, roll } = m;
      drawQuad(tex, {
        x: x + 1.1,
        y: y + d * 0.039,
        width: d * 1.045,
        height: d * 1.04,
        angle: roll,
        fill: 1,
        tint: [0.115, 0.016, 0.135],
        alpha: 0.57 * alpha,
      });
      drawQuad(tex, {
        x,
        y,
        width: d,
        height: d,
        angle: roll,
        alpha,
        tint: [1.08, 1.035, 1.08],
      });
    }
    for (const { x, y, d, i, phase, alpha, roll } of layer) {
      const g = (0.5 + 0.5 * cos(phase * 1.94)) ** 5;
      if (g < 0.22) continue;
      const size = d * (0.27 + 0.41 * g);
      drawQuad(star, {
        x: x - (i ? 0.29 : 0.2) * d,
        y: y + 0.14 * d,
        width: size,
        height: size,
        angle: 0.33 + roll,
        tint: [1.6, 1.6, 1.44],
        alpha: alpha * g,
        add: 1,
      });
    }
  }
  function solo(i: number, t: number, n: number) {
    if (t < 0 || t > 1.1) return;
    const s = side(i),
      cx = i ? 941 : 240,
      cy = i ? 261 : 345;
    for (let j = 0; j < n; j++) {
      const u = (j + 0.5) / n,
        seed = 17 * i + 11 * j;
      const q = span(t, 0.015 + 0.155 * u, 0.81 + 0.12 * rnd(j));
      const life = easeOut(span(q, 0, 0.15)) * fade(q, 0.55, 1);
      if (!life) continue;
      const r = easeOut(span(q, 0, 0.72)),
        a = s * (u * tau + q * 2.3);
      const tilt = s * 0.22 * cos(a);
      let x,
        y,
        size = 52 + 26 * rnd(seed),
        dx = 0,
        dy = 0;
      switch (k) {
        case 1:
          x = cx + 187 * r * cos(a);
          y = cy + (i ? 125 : 161) * r * sin(a);
          size = 89 - 22 * u;
          break;
        case 2:
          x = mix(i ? 1320 : -60, i ? 540 : 780, q + 0.35 * (0.52 - u));
          y = 576 + 64 * sin(u * 5.3 + q * 6.2 + i * pi) - i * 353;
          dx = s * 49;
          dy = 12;
          break;
        case 3:
          x = (i ? 936 : 241) + 370 * (u - 0.5) + 410 * (0.33 - q);
          y = 88 + q * 730 + 61 * sin(7 * u);
          dx = 56;
          dy = -100;
          size *= 0.6 + q;
          break;
        case 4:
          x = cx + 184 * r * cos(a * 0.83);
          y = cy + 206 * r * sin(a * 0.83) + 83 * q * q;
          dx = -cos(a * 0.83) * 50;
          dy = -sin(a * 0.83) * 51;
          break;
        case 5: {
          const [hx, hy] = heart(u);
          x = ox - 44 + s * 438 * hx * r;
          y = oy + 15 + 539 * hy * r;
          size = 69;
          break;
        }
        case 6:
          x = (i ? 1192 : 93) - s * (travelRatio(j, i) - 0.21) * 745 * q;
          y = 713 - (336 + 232 * rnd(seed)) * sin(pi * q);
          dx = s * (u - 0.29) * 38;
          dy = 78 * cos(pi * q);
          break;
        case 7: {
          const b = s * (u * 4.45 + q * 3);
          x = cx + (98 + 214 * u) * r * cos(b);
          y = cy + (75 + 193 * u) * r * sin(b);
          size = 38 + 53 * u;
          break;
        }
        case 8: {
          const [fx, fy] = frame(u);
          x = 640 + s * (fx + 106 * (1 - r));
          y = fy + 116 * (1 - r);
          size = 50 + 25 * (j % 4 === 0 ? 1 : 0);
          break;
        }
        default:
          return;
      }
      pearl(i, x, y, size * (0.78 + 0.22 * life), life, tilt, seed, j, dx, dy);
    }
  }
  function hold(t: number) {
    const q = smooth(span(t, 0.035, 0.42));
    for (let i = 0; i < 2; i++) {
      const s = side(i),
        n = layout.first;
      for (let j = 0; j < n; j++) {
        const u = j / n,
          b = t * (1.8 + k * 0.16) + u * tau;
        const r = 1 + 0.07 * sin(7 * t) - 0.12 * clamp(t);
        pearl(
          i,
          ox + (i ? 335 : -398) + s * (102 + 3 * n) * r * cos(b),
          oy - (i ? 132 : 65) + (119 + 3 * n) * r * sin(b),
          36 + 17 * sin(b) ** 2,
          0.96 * q,
          s * 0.32 * cos(b),
          j + i,
        );
      }
    }
  }
  function chorus(t: number, strength: number) {
    const n = layout.third / 2;
    const lifetime = strength === 2 ? 1.48 : strength ? 1.27 : 1.13;
    const T = t / lifetime,
      weight = [0.8, 0.94, 1][strength];
    if (t < 0 || T > 1) return;
    award = strength === 2 && t < 1.21;
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < n; j++) {
        const u = (j + 0.5) / n,
          seed = j + i * 97,
          s = side(i);
        const rng = rnd(seed),
          b = rnd(seed, 1),
          z = rnd(seed, 2);
        let x,
          y,
          d,
          a = 1,
          r = 0,
          depth = u,
          dx = 0,
          dy = 0,
          colour = i;
        const q = easeOut(span(t, 0.01 + 0.065 * rng, 0.415)),
          end = smooth(span(T, 0.49, 0.51));
        const life = easeOut(span(t, 0.01 + 0.08 * z, 0.14)) * fade(T, 0.59, 1);
        switch (k) {
          case 1: {
            const angle = tau * u + s * (t * 1.78 + 0.1);
            const R = 0.38 + 0.62 * q + end * 0.36;
            x = ox + (i ? 100 : -277) + cos(angle) * (i ? 218 : 231) * R;
            y = oy + (i ? -180 : -18) + sin(angle) * (i ? 170 : 195) * R;
            d = 86 + 21 * sin(angle);
            depth = sin(angle);
            dx = sin(angle) * s * 103;
            dy = -cos(angle) * s * 103;
            r = 0.34 * cos(angle) * s;
            break;
          }
          case 2: {
            const p = frac(u - 0.19 + t * 0.34);
            x = 1320 * p - 20;
            y =
              576 +
              48 * p +
              sin(p * 3.4 * pi - t * 5.2 + i * pi) * (87 - 39 * p) +
              190 * (1 - q) +
              146 * end;
            d = 60 + 28 * (0.5 + 0.5 * cos(p * 2 * pi + i * pi - t * 4.3));
            a = smooth(span(p, 0, 0.06)) * fade(p, 0.94, 1);
            r = 0.38 * cos(p * 3.4 * pi - t * 5.2 + i * pi);
            dx = -62;
            dy = dx * r * 0.8;
            break;
          }
          case 3: {
            const p = frac(j * 0.287 + i * 0.39 + T * (0.9 + 0.23 * b));
            x = 29 + ((j * 7) % n) * 84 + 39 * i + 315 * (0.51 - p);
            y = 60 + p * 735 + 26 * sin(3 * seed);
            d = (59 + 72 * z) * (0.55 + 0.66 * p);
            r = 0.39 + 0.47 * sin(t * 3 + seed);
            a = fade(p, 0.84, 1) * smooth(span(p, 0, 0.15));
            dx = 62 + 35 * b;
            dy = -123 - 58 * b;
            depth = p;
            colour = (j + i) % 2;
            break;
          }
          case 4: {
            const low = j >= 12,
              v = low ? (j - 12 + 0.5) / 6 : (j + 0.5) / 12;
            const m = span(t, low ? 0.26 : i ? 0.1 : 0.02, low ? 1 : 0.99);
            const ang = low
              ? pi + 0.28 + ((pi - 0.56) * (v + i)) / 2
              : tau * v + s * (0.14 + m * 0.38);
            const rad =
              (low ? 304 : 237) *
              (0.21 + 0.79 * easeOut(span(m, 0, 0.66)) + 0.31 * m) *
              (low ? 1 : j % 2 ? 0.87 : 1);
            x =
              (low ? 738 : i ? 1022 : 254) + rad * cos(ang) * (low ? 1.39 : 1);
            y =
              (low ? 693 : i ? 278 : 369) +
              rad * sin(ang) * (low ? 0.37 : i ? 0.58 : 0.85) +
              60 * m * m;
            d = (low ? 71 : j % 2 ? 68 : 90) * (1 - 0.21 * m);
            dx = -cos(ang) * rad * 0.74;
            dy = -sin(ang) * rad * (low ? 0.33 : i ? 0.49 : 0.71);
            a = easeOut(span(m, 0, 0.11)) * fade(m, 0.61, 1);
            r = 0.29 * cos(ang);
            depth = low ? 1 : j % 2;
            break;
          }
          case 5: {
            const delay = 0.24 * u;
            const open = easeOut(span(t, delay, 0.24));
            const [hx, hy] = heart(u);
            const size =
              (0.47 + 0.53 * open) * (1 + 0.034 * cos(t * 11) + end * 0.38);
            x = ox - 105 + s * 418 * hx * size;
            y = oy + 5 + 525 * hy * size + end * 45;
            a = easeOut(span(t, delay, 0.09));
            d = 54 + 18 * cos(pi * (u * 3 - t * 2)) ** 6;
            r = s * (u - 0.55) * 0.39;
            const [bx, by] = heart(max(0, u - 0.031));
            dx = s * (bx - hx) * 418 * size;
            dy = (by - hy) * 525 * size;
            break;
          }
          case 6: {
            const p = span(T, u * 0.37, 0.655);
            const travel = travelRatio(j, i);
            const arc = 385 + 180 * b;
            x = (i ? 1216 : 65) - s * (travel - 0.12) * 945 * p;
            y = 735 - 4 * p * (1 - p) * arc;
            d = (49 + 42 * z) * (0.88 + 0.26 * p);
            r = s * (p - 0.33) * 1.92;
            a = smooth(span(p, 0, 0.14)) * fade(p, 0.85, 1);
            dx = s * (travel - 0.18) * 87;
            dy = 107 * (1 - 2 * p);
            depth = p;
            break;
          }
          case 7: {
            const theta = u * 1.59 * tau + pi * i + t * 2.06;
            const rad = (0.36 + 0.64 * q + 0.59 * end) * (0.18 + 0.87 * u);
            x = ox - 84 + 535 * rad * cos(theta);
            y = oy + 34 + 284 * rad * sin(theta) - 121 * rad * cos(theta);
            d = (29 + 56 * u) * (0.95 + 0.13 * sin(theta));
            r = 0.45 * cos(theta);
            dx = 52 * rad * sin(theta);
            dy = -33 * rad * cos(theta);
            a = 0.87 + 0.13 * sin(theta);
            break;
          }
          case 8: {
            if (j < 21) {
              const f = (j + 0.48) / 21;
              const [fx, fy] = frame(f);
              const build = easeOut(span(t, 0.17 * f, 0.23));
              const pulse = (0.5 + 0.5 * cos(t * 12 - 13 * f)) ** 6;
              x = 640 + s * (fx + 87 * (1 - build) + end * 86);
              y = fy + 92 * (1 - build) + end * 84;
              d = 56 + 19 * pulse;
              r = s * 0.11 * sin(6 * f + t * 4);
              a = build;
              colour = (j + i) % 2;
              depth = 2;
            } else {
              const f = (j - 21 + 0.5) / 21;
              const theta = tau * f + s * t * 0.54;
              const len =
                (0.15 + easeOut(span(t, 0.14 + 0.14 * b, 0.46))) *
                  (0.64 + 0.49 * z) +
                0.6 * end;
              x = (i ? 960 : 320) + cos(theta) * len * 278;
              y = (i ? 340 : 392) + sin(theta) * len * 237 + 84 * T * T;
              a = easeOut(span(t, 0.14 + 0.14 * b, 0.13)) * fade(T, 0.53, 0.95);
              d = 33 + 47 * rng;
              dx = -52 * cos(theta);
              dy = -47 * sin(theta);
              r = 0.44 * cos(theta);
            }
            break;
          }
          default:
            return;
        }
        const level = life * a;
        pearl(
          colour,
          x,
          y,
          d * weight * (0.68 + 0.32 * life),
          level,
          r,
          seed,
          depth,
          dx,
          dy,
        );
      }
  }
  function travelRatio(j: number, i: number) {
    return frac(j * 0.618033988 + i * 0.52 + 0.24);
  }
  function climb(run: number) {
    const env = smooth(span(run, 0.15, 0.32)) * fade(run, 1.75, 2.54);
    for (let i = 0; i < 2; i++) {
      const s = side(i),
        n = Math.min(17, layout.second);
      for (let j = 0; j < n; j++) {
        const p = frac(j / n + run * (0.64 + k * 0.027) + i * 0.03);
        const shift =
          k === 1
            ? 60 * sin(p * 5 + run * 6)
            : k === 2 || k === 7
              ? 123 * sin(p * 7 + run * 3)
              : k === 5
                ? 135 * sin(p * pi)
                : 105 * sin(9 * j + 3 * i);
        const x = ox + 79 + s * (424 + shift) + 143 - 328 * p;
        const y = 41 + 726 * p;
        pearl(
          i,
          x,
          y,
          35 + 45 * p,
          env * fade(p, 0.83, 1),
          s * 0.27,
          j + i,
          0,
          37,
          -72,
        );
      }
    }
  }
  return (
    at: Point,
    { pattern, hits, phase, pressed, jump, rise, extra }: Cue,
  ) => {
    // EXTRA never hints at an award before the finger leaves the last reel.
    k = extra && world.time < jump ? 1 : pattern;
    layout = layouts[k - 1];
    clock = world.time;
    ox = at.x;
    oy = at.y;
    layer.length = 0;
    award = false;
    for (const h of hits) {
      const t = clock - h.at;
      if (h.step === 3) chorus(t, h.value >= 300 ? 2 : h.value >= 100 ? 1 : 0);
      else if (phase < 3 || clock - pressed < 0.16)
        solo(h.step - 1, t, h.step === 1 ? layout.first : layout.second);
    }
    if (phase === 3 && clock < jump) hold(clock - pressed);
    award = false;
    if (clock - rise > 0 && clock - rise < 2.55) climb(clock - rise);
    draw();
  };
}
