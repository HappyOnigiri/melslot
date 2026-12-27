import { drawNumber, numberLength, type Numerals } from "./numerals.ts";
import { span, mix, smooth, decay } from "./motion.ts";
import type { World } from "./world.ts";
import type { Pop } from "./hud.ts";
import type { Rgb } from "./gl.ts";
const tau = 2 * Math.PI;
const rose: Rgb = [1.8, 0.24, 0.59],
  cyan: Rgb = [0.15, 1.32, 2.1],
  light: Rgb = [1.8, 1.35, 0.44];
const rainbow = (n: number): Rgb => {
  const wave = (i: number) =>
    0.26 + 1.42 * (0.5 + 0.5 * Math.cos(n + i * 2.094)) ** 2;
  return [wave(0), wave(1), wave(2)];
};
export function createClimbAward(world: World) {
  const { painter, shapes } = world;
  const halo = (
    x: number,
    y: number,
    w: number,
    h: number,
    color: Rgb,
    a: number,
  ) =>
    painter.draw(shapes.glow, {
      x,
      y,
      width: w,
      height: h,
      tint: color,
      alpha: a,
      add: 1,
    });
  const sparkle = (x: number, y: number, size: number, tint: Rgb, alpha = 1) =>
    painter.draw(shapes.star, {
      x,
      y,
      width: size,
      height: size,
      alpha,
      tint,
      add: 1,
    });
  function stars(
    x: number,
    y: number,
    rx: number,
    ry: number,
    phase: number,
    alpha: number,
    count: number,
    bright = false,
  ) {
    if (alpha <= 0.01) return;
    for (let k = 0; k < count; k++) {
      const a = (k * tau) / count + phase;
      const s =
        3 + Math.pow(0.5 + 0.5 * Math.sin(k * 2.399 + world.time * 7), 3) * 9;
      const c = bright ? rainbow(a * 2) : k % 2 ? cyan : rose;
      const px = x + Math.cos(a) * rx,
        py = y + Math.sin(a) * ry;
      painter.draw(k % 9 === 0 ? shapes.star : shapes.core, {
        x: px,
        y: py,
        width: k % 9 === 0 ? s * 3.6 : s,
        height: k % 9 === 0 ? s * 3.6 : s,
        tint: c,
        alpha,
        add: 1,
      });
    }
  }

  return {
    total(bump: number, goal: number, value: number) {
      if (!value || world.calm) return;
      const age = world.time - bump;
      if (age > 0.72 || age < 0) return;
      const q = value >= 300 ? 1 : value >= 100 ? 0.75 : 0.4;
      const a = (1 - span(age, 0.12, 0.6)) * q;
      const x = 1246 - numberLength(String(goal), 98) * 0.5;
      halo(x, 88, 480, 280, light, a * 0.65);
      stars(x, 88, 120 + 150 * age, 65 + 65 * age, age * 1.7, a, 39, true);
    },
    number(
      numerals: Numerals,
      pop: Pop,
      age: number,
      fly: number,
      pull: number,
      x: number,
      y: number,
      size: number,
      glow: number,
    ) {
      const { value, text, finish, slam } = pop;
      const large = value >= 300;
      const strength = large
        ? 1
        : value >= 100
          ? 0.77
          : value >= 50
            ? 0.53
            : 0.3;
      const alpha =
        (1 - span(pull, 0.63, 0.34)) * (slam ? span(age, -0.1, 0.065) : 1);
      if (!alpha) return;
      const rise = span(age, 0, 0.24);
      const hold = 1 - smooth(span(fly, 0, 0.78));
      const hit = decay(Math.max(age, 0), 0.18);
      const k = large ? 1.19 : value >= 100 ? 1.08 : 1;
      const h = Math.min(size * (1 + (k - 1) * hold), large ? 283 : 235);
      const tx = Math.min(
        x + (large ? mix(-86, 0, pull) : 0),
        1242 - numberLength(text, h) * 0.5,
      );
      const ty = y + (large ? mix(-12, 0, pull) : 0);
      const spread = numberLength(text, h) * 0.5;
      const aura = alpha * strength * hold;
      const c: Rgb = [1.28, 0.55, 1.3];
      const edge = large ? 2 : 1;
      halo(tx, ty, spread * 3.5, h * 2.5, c, aura * (0.25 + 0.25 * hit));
      if (age >= 0 && value >= 50) {
        stars(
          tx,
          ty,
          spread * (1 + 0.15 * rise),
          h * 0.5 * (1.22 + 0.28 * rise),
          age * 1.18,
          aura * 0.9,
          large ? 64 : 34,
          large,
        );
      }
      if (large && age >= 0 && age < 0.52) {
        const a = 1 - span(age, 0.04, 0.48);
        drawNumber(painter, numerals, text, {
          x: tx,
          y: ty,
          height: h * (1.02 + age * 0.38),
          finish,
          look: { alpha: a * 0.32, add: 1, tint: [1.45, 1.25, 1.25] },
        });
      }
      if (value >= 100) {
        for (let n = 1; n <= 2; n++)
          drawNumber(painter, numerals, text, {
            x: tx,
            y: ty + (3 - n) * 3,
            height: h,
            finish,
            look: {
              alpha: alpha * 0.95,
              fill: 1,
              tint: n === 1 ? [0.18, 0.06, 0.1] : [0.76, 0.45, 0.16],
            },
          });
      }
      drawNumber(painter, numerals, text, {
        x: tx,
        y: ty,
        height: h,
        finish,
        look: {
          alpha,
          tint: [1 + glow * 0.85, 1 + glow * 0.8, 1 + glow * 0.75],
          skew: fly * 0.18,
        },
        each(i) {
          const q = span(age, 0.013 * i, 0.17);
          return { dy: slam ? Math.sin(q * Math.PI) * (-h * 0.08) : 0 };
        },
      });
      if (age >= 0) {
        for (let j = 0; j < (large ? 7 : 3); j++) {
          const f = span(age, j * 0.064, 0.3);
          if (!f || f >= 1) continue;
          const px = tx + spread * (f * 2 - 1),
            py = ty + (j % 2 ? -0.31 : 0.24) * h;
          sparkle(
            px,
            py,
            edge * (32 + 24 * strength) * Math.sin(f * Math.PI),
            [1.8, 1.8, 1.7],
            alpha,
          );
        }
      }
    },
  };
}
