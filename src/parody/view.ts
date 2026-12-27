import { parodyChannels } from "../audio.ts";
import { asset } from "../files.ts";
import { takeFile } from "../sound-files.ts";
import { parodyFiles } from "../scene-files.ts";
import { sceneFont, scenePicture } from "../scene-loading.ts";
import { element } from "../dom.ts";
import { lastTurn, type Parody } from "../engine/parody.ts";
import type { GameState } from "../engine/types.ts";
import library from "./library.json";
import { picturesByTurn } from "./pictures.ts";
import { player } from "./player.js";
import { titles } from "./titles.ts";
import { returnToBonus } from "./shop-return.ts";
import "./view.css";

type Bank = Record<string, AudioBuffer>;
async function loadSound(
  id: Parody["id"],
  ac: AudioContext,
  effects: Bank,
  music: Bank,
) {
  const data = library[id];
  const audio = await takeFile(asset(parodyFiles(id).audio)).catch(() => null);
  if (!audio) return;
  const load = async (bank: Bank, k: string, range: unknown) => {
    if (!Array.isArray(range)) return;
    const [start, length]: unknown[] = range;
    if (typeof start !== "number" || typeof length !== "number") return;
    bank[k] = await ac.decodeAudioData(audio.slice(start, start + length));
  };
  await Promise.allSettled([
    ...Object.entries(data.sfx).map(([k, v]) => load(effects, k, v[0])),
    ...Object.entries(data.bgm).map(([k, v]) => load(music, k, v[0])),
  ]);
}
function prepare(canvas: HTMLCanvasElement, p: Parody) {
  const data = library[p.id];
  const files = parodyFiles(p.id);
  const images: Record<string, HTMLImageElement> = {};
  const effects: Bank = {},
    music: Bank = {};
  const bus = parodyChannels();
  const turns = picturesByTurn[p.id].map((row) => row.split(" "));
  const paths: Record<string, string> = files.pictures;
  const decoding = new Map<string, Promise<void>>();
  // Start in play order. Retain any in-flight preload before the next
  // scene replaces it, but only promote the current game to high priority.
  for (const key of new Set(turns.slice(p.turn - 1).flat())) {
    const image = scenePicture(
      paths[key],
      turns[p.turn - 1].includes(key) ? "high" : "low",
    );
    images[key] = image;
    decoding.set(
      key,
      image.decode().catch(() => undefined),
    );
  }
  const common = Promise.allSettled([
    ...files.fonts.map(sceneFont),
    bus.ac && loadSound(p.id, bus.ac, effects, music),
  ]);
  let first = true;
  async function wait(turn: number) {
    const jobs = turns[turn - 1].map((key) => {
      images[key].fetchPriority = "high";
      return decoding.get(key);
    });
    // Match the first-view watchdog. Missing art is skipped by drawing.js.
    // Do not charge a stalled sound or font to every subsequent lever.
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      Promise.all([first && common, ...jobs]),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, 20000);
      }),
    ]);
    clearTimeout(timer);
    first = false;
  }
  const film = player(canvas, data, p.route, images, effects, music, bus);
  // A restored or muted canvas can precede the gesture that opens Web Audio.
  // Connect the same player without replaying the cut or its opening effects.
  function listen() {
    if (bus.ac) return;
    const channels = parodyChannels();
    if (!channels.ac) return;
    Object.assign(bus, channels);
    void loadSound(p.id, channels.ac, effects, music).then(() =>
      film.resumeMusic(),
    );
  }
  return { ...film, listen, wait };
}
const screen = element(".lcd");
let endReturn: (() => void) | undefined;
let previous: GameState | undefined;
let current:
  | {
      canvas: HTMLCanvasElement;
      p: Parody;
      ready: Promise<void>;
      film: ReturnType<typeof prepare>;
      waiting: boolean;
    }
  | undefined;
// firstView can find DOM pictures, but not those drawn into the canvas.
export function parodyPainted() {
  return current?.ready;
}
// Include the first cut's loading time. A restored game starts on its
// completed frame, so its first paint releases the lever immediately.
export function parodyPlaying() {
  return !!current && (current.waiting || current.film.playing());
}
export function showParody(
  s: GameState,
  aligning: boolean,
  done: () => void,
  skipEffects = false,
) {
  const restore = previous !== s;
  if (restore || s.parody || !s.spin || s.mode !== "bonus") {
    endReturn?.();
    endReturn = undefined;
  }
  previous = s;
  const p = s.parody;
  let finalCut: HTMLCanvasElement | undefined;
  // The winning lever consumes the parody. Keep its canvas under the guide
  // until the award card takes over, without restarting the final cut.
  if (
    !restore &&
    !p &&
    s.spin?.verdict?.won &&
    current &&
    current.p.id !== "shop" &&
    lastTurn(current.p)
  ) {
    if (aligning) {
      current.canvas.dataset.outgoing = "";
      current.film.mute();
      return undefined;
    }
    // Keep the painted pixels for a late award image, without encoding them.
    if (current.canvas.isConnected) finalCut = current.canvas;
  }
  const visible = p && !s.resultBet && !skipEffects;
  if (
    current &&
    (!visible ||
      restore ||
      current.p.id !== p.id ||
      current.p.route !== p.route)
  ) {
    current.film.stop();
    current.canvas.remove();
    if (
      !restore &&
      !p &&
      s.spin &&
      s.mode === "bonus" &&
      !current.waiting &&
      current.p.id === "shop" &&
      lastTurn(current.p) &&
      current.film.rewardTag
    )
      endReturn = returnToBonus(
        screen,
        current.canvas,
        current.film.rewardTag(),
        current.p.route === "mai",
      );
    current = undefined;
  }
  if (!visible) return finalCut;
  if (current) {
    current.film.listen();
    if (current.p.turn === p.turn) return undefined;
    current.film.pause(p.turn);
  }
  const canvas = current?.canvas ?? document.createElement("canvas");
  if (!current) {
    canvas.width = 1600;
    canvas.height = 900;
    canvas.id = "parody";
    canvas.dataset.id = p.id;
    canvas.setAttribute("aria-label", titles[p.id]);
  }
  const film = current?.film ?? prepare(canvas, p);
  const ready = film.wait(p.turn).then(() => {
    if (current?.canvas !== canvas || current.p !== p) return;
    current.waiting = false;
    canvas.dataset.turn = String(p.turn);
    const outgoing = canvas.hasAttribute("data-outgoing");
    if (outgoing) film.mute();
    else film.listen();
    film.play(p.turn, outgoing || restore, done);
    if (canvas.isConnected) return;
    screen.append(canvas);
    if (!restore && !outgoing)
      canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140 });
  });
  current = { canvas, p, ready, film, waiting: true };
  return undefined;
}
