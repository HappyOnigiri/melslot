// Keep the last visible jewels on their own side of the riders. Store
// only the drawing commands, never the screen, the HUD or a GPU copy.
import type { World } from "./world.ts";
import type { Quad, Sprite } from "./gl.ts";
import { smooth, span, easeOut } from "./motion.ts";

const duration = 0.46;
type Pass = { sprites: Sprite[]; quads: Quad[] };
function layers(): Pass[] {
  return Array.from({ length: 3 }, () => ({ sprites: [], quads: [] }));
}
type Tail = { at: number; frame: Pass[]; x: number; y: number };

export function createFade(world: World) {
  const { painter } = world;
  let current = layers(),
    x = 0,
    y = 0,
    pass = current[0];
  const tails: Tail[] = [];
  function begin() {
    for (const { sprites, quads } of current) sprites.length = quads.length = 0;
    x = painter.camera.x;
    y = painter.camera.y;
    while (tails.length && world.time - tails[0].at >= duration) tails.shift();
  }
  function paint(sprite: Sprite, q: Quad) {
    if ((q.alpha ?? 1) <= 0) return;
    pass.sprites.push(sprite);
    pass.quads.push(q);
    painter.draw(sprite, q);
  }
  function reset(lever: boolean) {
    if (lever && current.some((p) => p.quads.length)) {
      tails.push({ at: world.time, frame: current, x, y });
      current = layers();
    }
    if (!lever) tails.length = 0;
    begin();
  }
  function enter(i: 0 | 1 | 2) {
    pass = current[i];
    for (const t of tails) {
      const u = span(world.time - t.at, 0, duration);
      const fade = 1 - smooth(u),
        float = easeOut(u);
      const { quads, sprites } = t.frame[i];
      const dx = painter.camera.x - t.x;
      const dy = painter.camera.y - t.y - 23 * float;
      for (let j = 0; j < quads.length; j++) {
        const q = quads[j];
        painter.draw(sprites[j], {
          ...q,
          x: q.x + dx + (q.x - 640) * 0.017 * float,
          y: q.y + dy,
          alpha: (q.alpha ?? 1) * fade,
        });
      }
    }
  }
  return { begin, enter, paint, reset };
}
