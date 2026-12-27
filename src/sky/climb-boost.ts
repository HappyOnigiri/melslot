import type { World } from "./world.ts";
import type { Rgb, Sprite } from "./gl.ts";
import { span, mix, easeOut, smooth } from "./motion.ts";
import { createFade } from "./climb-fade.ts";
import {
  createRiders,
  type Beat,
  type Cue,
  type Point,
} from "./climb-riders.ts";
import { createScore } from "./climb-score.ts";

const tau = 2 * Math.PI;
const warm: Rgb = [1.64, 0.22, 0.49],
  ice: Rgb = [0.16, 1.1, 1.63],
  gold: Rgb = [1.72, 1.24, 0.48];
const rose: Rgb = [1.8, 0.24, 0.59],
  cyan: Rgb = [0.15, 1.32, 2.1],
  light: Rgb = [1.8, 1.35, 0.44];

export function createBoost(world: World) {
  const { painter, shapes } = world,
    { glow, star, core } = shapes;
  const cue: Cue = {
    phase: 0,
    pressed: -80,
    jump: Infinity,
    rise: -80,
    hits: [],
    pattern: 1,
    extra: false,
  };
  const riders = createRiders(world, cue);
  const tail = createFade(world);
  const notes: Sprite[][] = [];
  const renderScore = createScore(world, notes, tail.paint);
  function ready() {
    if (notes.length) return true;
    const sheet = world.art.get("jewels");
    if (!sheet) return false;
    for (let i = 0; i < 2; i++) {
      notes.push(
        Array.from({ length: 17 }, (_, j) =>
          painter.cell(sheet.texture, j * 224, i * 224, 224, 224),
        ),
      );
    }
    return true;
  }
  function jetBurst(
    x: number,
    y: number,
    tint: Rgb,
    size: number,
    force: number,
  ) {
    for (let k = 0; k < 42 * force; k++) {
      const a = k * 2.39996,
        dist = 200 + Math.random() * 550;
      const s = (0.4 + Math.random() * 0.65) * size;
      world.grains.add({
        sprite: k % 6 === 0 ? shapes.star : shapes.core,
        x,
        y,
        vx: Math.cos(a) * dist,
        vy: Math.sin(a) * dist * 0.85 - 90,
        life: 0.5 + Math.random() * 0.5,
        from: s,
        to: 5,
        tint,
        twinkle: 2.2,
        drag: 0.75,
        alpha: 0.78,
        fade: 0.7,
      });
    }
  }
  function pulse(h: Beat) {
    if (world.calm) return;
    const { step, value, x, y } = h;
    const big = value >= 300,
      strong = value >= 100,
      colour = step === 1 ? rose : step === 2 ? cyan : light;
    const force = (big ? 2.1 : strong ? 1.3 : 0.68) * 0.48;

    if (step === 1) jetBurst(135, 335, colour, 26, force);
    else if (step === 2) jetBurst(945, 235, colour, 26, force);
    else {
      jetBurst(131, 345, rose, 20, force * 0.68);
      jetBurst(925, 234, cyan, 20, force * 0.68);
      jetBurst(x, y, light, 24, force);
    }
  }
  const glowAt = (
    x: number,
    y: number,
    size: number,
    tint: Rgb,
    alpha: number,
  ) =>
    tail.paint(glow, { x, y, width: size, height: size, tint, alpha, add: 1 });
  const dot = (
    x: number,
    y: number,
    d: number,
    tint: Rgb,
    a: number,
    kind = core,
    angle = 0,
  ) =>
    tail.paint(kind, {
      x,
      y,
      width: d,
      height: d,
      tint,
      alpha: a,
      angle,
      add: 1,
    });
  function jewel(
    i: number,
    x: number,
    y: number,
    s: number,
    a: number,
    t: number,
    r = 0,
  ) {
    if (a < 0.01 || s < 3) return;
    const angle = r - 0.105 + 0.2 * Math.sin(t * 4.1 + i * 1.4);
    const idx = Math.round(8 + 7.8 * Math.sin(t * 5.7 + i * 0.86));
    const photo = notes[i][idx],
      c = i ? ice : warm;
    glowAt(x, y, s * 2.45, c, 0.19 * a);
    tail.paint(photo, {
      x: x - 1,
      y: y + s * 0.035,
      width: s * 1.021,
      height: s * 1.026,
      angle,
      alpha: 0.43 * a,
      fill: 1,
      tint: [0.09, 0.025, 0.12],
    });
    tail.paint(photo, {
      x,
      y,
      width: s,
      height: s,
      angle,
      alpha: a,
      tint: [1.04, 1.02, 1.04],
    });
    const glint = Math.pow(0.5 + 0.5 * Math.cos(11 * t + 2 * i), 5);
    const u = (i ? -0.32 : -0.22) * s,
      v = (i ? 0.21 : 0.18) * s;
    const px = x + Math.cos(angle) * u - Math.sin(angle) * v,
      py = y + Math.sin(angle) * u + Math.cos(angle) * v;
    dot(
      px,
      py,
      s * (0.15 + 0.44 * glint),
      [1.6, 1.65, 1.5],
      a * (0.31 + 0.68 * glint),
      star,
      0.33 + t * 0.6,
    );
    if (s > 71)
      dot(
        x + (i ? 0.28 : 0.03) * s,
        y - 0.36 * s,
        s * 0.34,
        [1.8, 1.38, 0.92],
        a * 0.86 * (1 - glint),
        star,
        angle + 0.12,
      );
  }
  function spray(
    at: Point,
    i: number,
    intensity: number,
    a: number,
    age: number,
  ) {
    const x = at.x + (i ? 310 : -366),
      y = at.y - (i ? 176 : 74);
    const color = i ? ice : warm;
    glowAt(x, y, 350, color, a * 0.32);
    for (let k = 0; k < 26; k++) {
      const arg = k * 2.399963 + age * (i ? 1 : -1);
      const r =
        24 + easeOut(span(age, 0, 0.61)) * (82 + 100 * Math.sin(k * 3.3) ** 2);
      const px = x + r * Math.cos(arg),
        py = y + r * Math.sin(arg);
      if (py < 145 || (px > at.x - 338 && px < at.x + 224 && py < at.y - 10))
        continue;
      const big = k % 5 === 0;
      dot(
        px,
        py,
        (big ? 36 : 8) *
          (0.8 + 0.6 * Math.sin(k * 2 + age * 5) ** 6) *
          intensity,
        k % 3 ? color : gold,
        a * 0.84,
        big ? star : core,
        age,
      );
    }
  }
  // Each side keeps its own colour, arc and silhouette until the shared downbeat.
  function solo(at: Point, h: Beat, i: number, age: number, weight: number) {
    const tint = i ? ice : warm;
    const c = i ? 1 : -1;
    const x = at.x + (i ? 286 : -432),
      y = at.y - (i ? 146 : 92);
    const toX = h.x,
      toY = h.y;
    function path(q: number) {
      const b = Math.sin(q * Math.PI);
      if (!i) return [mix(x, toX, q) - 95 * b, mix(y, toY, q) + 189 * b];
      return [mix(x, toX, q) + 124 * b, mix(y, toY, q) - 8 * b];
    }
    const a = 1 - smooth(span(age, 0.33, 0.53));
    spray(at, i, weight, a, age);
    for (let j = 0; j < 28; j++) {
      const t = span(age, j * 0.008, 0.57);
      if (t === 0 || t === 1) continue;
      const [fx, fy] = path(smooth(t));
      const offset = Math.sin(t * Math.PI) * (4 + 14 * Math.sin(j * 2));
      dot(
        fx + offset,
        fy + offset * (i ? -1 : 1),
        j % 7 ? 9 : 36,
        j % 3 ? tint : gold,
        a * (1 - t ** 4) * 0.8,
        j % 7 ? core : star,
        t * 2,
      );
    }
    for (let j = 1; j >= 0; j--) {
      const q = span(age, 0.016 + j * 0.177, 0.62);
      if (q <= 0 || q >= 1) continue;
      const p =
        j === 0
          ? 0.17 * q + 0.83 * smooth(q ** 1.26)
          : 0.48 * q + 0.52 * smooth(q);
      const [fx, fy] = path(p);
      const d =
        [137, 79, 47][j] *
        (0.87 + 0.13 * weight) *
        easeOut(span(q, 0, 0.18)) *
        (1 - 0.6 * q * q);
      jewel(
        i,
        fx + c * j * 7,
        fy + j * 23,
        d,
        (1 - smooth(span(q, 0.69, 0.31))) * (0.99 - 0.12 * j),
        age + 0.31 * j,
        c * 0.11,
      );
    }
  }
  function charge(at: Point) {
    const { pressed } = cue;
    const t = world.time,
      age = t - pressed,
      q = smooth(span(age, 0, 0.33));
    const amp = span(age, 0, 1.25);
    for (const i of [0, 1]) {
      const sign = i ? 1 : -1;
      const x = at.x + (i ? 333 : -405) + sign * 16 * Math.sin(age * 6.2);
      const y = at.y - (i ? 142 : 93) + 16 * Math.sin(age * 5.1 + 2 * i);
      const r = 82 - amp * 24;
      for (let n = 0; n < 23; n++) {
        const p = t * sign * 3 + (n * tau) / 23;
        dot(
          x + Math.cos(p) * r,
          y + Math.sin(p) * r * 0.9,
          n % 6 ? 8 : 32,
          n % 4 ? (i ? ice : warm) : gold,
          q * 0.87,
          n % 6 ? core : star,
          p,
        );
      }
      jewel(i, x, y, (100 + amp * 24) * q, 0.97, age, 0.13 * sign);
    }
  }
  function chorus(at: Point, h: Beat, age: number, weight: number) {
    const high = h.value >= 100,
      loud = h.value >= 300;
    const life = high ? 1.14 : 0.82;
    const fade = 1 - smooth(span(age, life * 0.54, life * 0.46));
    if (!fade) return;
    const bloom = easeOut(span(age, 0, 0.32));
    for (const i of [0, 1]) {
      const sign = i ? 1 : -1;
      const cx = at.x + (i ? 307 : -419),
        cy = at.y - (i ? 142 : 46);
      spray(at, i, weight, fade, age);

      const q = span(age, 0, life);
      const spin = q * 2.45 + 0.12;
      const x = cx + sign * (Math.sin(spin) * 66 - 32);
      const y = i
        ? Math.max(223, cy + 15 * Math.sin(q * 4.4 + 1.75) - 12 * q)
        : cy + Math.sin(q * 4.4 + 1.75) * 38 - 54 * q;
      const d =
        (loud ? 168 : high ? 146 : 116) *
        (0.61 + 0.39 * bloom) *
        (1 - 0.14 * q) *
        (1 - 0.31 * smooth(span(age, 0.24, 0.46)));
      jewel(i, x, y, d, fade, age + 0.19 * i, 0.18 * sign);
    }
    if (high)
      for (let k = 0; k < 45; k++) {
        const p = span(age, (k % 7) * 0.033, 0.84);
        if (p <= 0 || p >= 1) continue;
        const ang = k * 2.39996;
        const x = at.x + (350 + p * 298) * Math.cos(ang),
          y = at.y + (226 + p * 225) * Math.sin(ang);
        if (
          x < 0 ||
          x > 1280 ||
          y < 155 ||
          (y < at.y && x > at.x - 335 && x < at.x + 240)
        )
          continue;
        dot(
          x,
          y,
          (k % 4 ? 11 : 45) * Math.sin(p * Math.PI),
          k % 3 ? (k % 2 ? ice : warm) : gold,
          fade * 0.82,
          k % 4 ? core : star,
          ang + p,
        );
      }
  }

  return {
    picture: () => riders.picture(),
    reset(stops = 0, lever = false) {
      riders.reset(stops, lever);
      tail.reset(lever);
      cue.phase = stops % 3;
      cue.pressed = cue.rise = -80;
      cue.jump = Infinity;
      cue.hits.length = 0;
      cue.pattern = 1;
      cue.extra = false;
    },
    take(stops: number, pattern: number, extra: boolean) {
      cue.phase = stops;
      cue.pressed = world.time;
      cue.pattern = pattern;
      cue.extra = extra;
    },
    drawTail() {
      tail.begin();
      tail.enter(0);
      tail.enter(1);
      tail.enter(2);
    },
    beat(at: number, step: number, value: number, x: number, y: number) {
      const hit = { at, step, value, x, y };
      cue.hits.push(hit);
      if (step === 3) cue.jump = at;
      world.at(at, () => pulse(hit));
    },
    ascend() {
      cue.rise = world.time;
    },
    ornaments(at: Point) {
      tail.enter(1);
      if (!world.calm && ready()) renderScore(at, cue);
    },
    back(at: Point) {
      const { hits, jump, rise } = cue;
      tail.begin();
      tail.enter(0);
      if (world.calm || !ready()) return;
      const t = world.time;
      const age = t - jump;
      if (age >= 0 && age < 1.45) {
        const h = hits.at(-1);
        if (!h) return;
        const alpha =
          (1 - smooth(span(age, 0.24, 1.15))) *
          (h.value >= 300 ? 1 : h.value >= 100 ? 0.72 : 0.46);
        for (let i = 0; i < 2; i++) {
          const side = i ? 1 : -1;
          const cx = at.x + side * 213,
            cy = at.y + 12;
          glowAt(cx, cy, 820, i ? ice : warm, 0.46 * alpha);
          for (let j = 0; j < 44; j++) {
            const p = easeOut(span(age, (j % 5) * 0.018, 0.55)),
              a = (j * tau) / 44 + side * age;
            const rx = 159 + p * 323,
              ry = 133 + p * 213;
            dot(
              cx + Math.cos(a) * rx,
              cy + Math.sin(a) * ry,
              j % 6 ? 10 : 40,
              j % 3 ? (i ? ice : warm) : gold,
              alpha * 0.77,
              j % 6 ? core : star,
              a,
            );
          }
        }
      }
      const run = t - rise;
      if (run > 0 && run < 2.8) {
        const fade = 1 - smooth(span(run, 1.88, 0.92));
        for (let k = 0; k < 34; k++) {
          const p = (k / 34 + run * 1.72) % 1;
          const c = k % 2;
          const x = at.x - 291 - p * 441,
            y =
              at.y +
              191 +
              p * 206 +
              Math.sin(p * 6.4 + run * 4 + c * Math.PI) * (31 + 70 * p);
          if (k % 7 === 0)
            jewel(c, x, y, 86 * (1 - 0.37 * p), fade * (1 - p), p + k, -0.32);
          else
            dot(
              x,
              y,
              (k % 4 ? 19 : 47) * (1 - p),
              c ? ice : warm,
              fade * (1 - p),
              k % 4 ? core : star,
            );
        }
      }
    },
    front(at: Point) {
      const { hits, jump, pressed, phase } = cue;
      tail.enter(2);
      if (world.calm || !ready()) return;
      const t = world.time;
      if (phase === 3 && t < jump) charge(at);
      for (const h of hits) {
        const age = t - h.at;
        if (age < 0 || age > 1.22) continue;
        const w = h.value >= 300 ? 1.24 : h.value >= 100 ? 1 : 0.86;
        if (h.step === 3) chorus(at, h, age, w);
        else if (phase <= h.step || t - pressed < 0.12)
          solo(at, h, h.step - 1, age, w);
      }
    },
  };
}
