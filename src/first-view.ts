import { warmOuting } from "./outing-view.ts";
import { unpacked } from "./inflate.ts";
import { restoredChallenge, finishChallengeRestore } from "./challenge-view.ts";
import { songLoaded, soundsLoaded } from "./sound-queue.ts";
import { easeLamps } from "./cabinet-lamps.ts";
import { registerServiceWorker } from "./service-worker.ts";
import { leaveStartup, startupSeen } from "./startup.ts";
import { prepareTitles } from "./titles/player.ts";
import { prepareMemo } from "./memo-title.ts";
import { prepareGlass } from "./sky/glass.ts";
import { restoredSky } from "./sky/stage.ts";
import { parodyPainted } from "./parody/view.ts";
import { prepareShrine } from "./shrine.ts";
import { prepareLightGuide } from "./light-guide.ts";
import { visitingShrine } from "./engine/shrine.ts";
import { $, element, type Action } from "./dom.ts";
import { loadGameSounds, prepareAudio } from "./audio.ts";
import type { Snapshot } from "./engine/types.ts";

/** One lost picture must not lock the player out for longer than this. */
const patience = 20000;

/** The pictures that the browser is about to paint inside an element. */
function picturesIn(root: Element) {
  const urls = new Set<string>();
  const visit = (node: Element) => {
    for (const part of [undefined, "::before", "::after"]) {
      const { display, content, backgroundImage, maskImage } = getComputedStyle(
        node,
        part,
      );
      if (!part && display === "none") return;
      if (part && content === "none") continue;
      const layers = backgroundImage + maskImage;
      for (const [, url] of layers.matchAll(/url\("(.+?)"\)/g)) urls.add(url);
    }
    if (node instanceof HTMLImageElement && node.currentSrc)
      urls.add(node.currentSrc);
    for (const child of node.children) visit(child);
  };
  visit(root);
  return urls;
}

/** Waits until the first view can be painted whole, without an empty glass. */
async function firstView(
  root: Element,
  deferSerif: boolean,
  canvas?: Promise<void>,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  await new Promise<void>((resolve) => {
    const wait = () => {
      clearTimeout(timer);
      timer = setTimeout(resolve, patience);
    };
    wait();
    const fonts = [...document.fonts]
      .filter((face) => !deferSerif || !face.family.includes("Melslot Serif"))
      .map((face) => face.load());
    const pictures = [...picturesIn(root)].map(async (url) => {
      const picture = new Image();
      picture.src = url;
      // A picture that fails to load leaves its place empty, as it always has.
      await picture.decode().catch(() => undefined);
      wait();
    });
    void Promise.allSettled([
      ...pictures,
      ...fonts,
      canvas,
      restoredChallenge(),
      restoredSky(),
    ]).then(() => resolve());
  });
  clearTimeout(timer);
}

export async function openCabinet(
  cabinet: HTMLElement,
  snapshot: () => Snapshot,
  update: Action,
) {
  // Have the basic effects ready for the first press.
  await unpacked().catch(() => undefined);
  easeLamps(cabinet, element(".housing"));
  update();
  const initial = snapshot().s;
  // The ordinary daily picture has no serif text. Restored scenes can have
  // captions in a canvas, which the browser cannot discover from the DOM.
  const deferSerif =
    initial.mode === "normal" &&
    !initial.parody &&
    !visitingShrine(initial) &&
    !initial.scene &&
    !initial.verdict &&
    !initial.resultNotice &&
    !initial.casino &&
    !initial.cue;
  await Promise.all([
    firstView(
      cabinet,
      deferSerif,
      visitingShrine(initial) ? prepareShrine() : parodyPainted(),
    ),
    startupSeen(),
  ]);
  finishChallengeRestore();
  // Everything else can follow while the player is already at the cabinet.
  performance.mark("cabinetReady");
  const { sound, s } = snapshot();
  loadGameSounds(sound, s);
  if (sound) prepareAudio();
  $("cabinet").inert = false;
  const entered = leaveStartup();

  warmOuting();
  prepareLightGuide();
  const titles = deferSerif
    ? songLoaded().then(() => {
        void document.fonts
          .load('900 1em "Melslot Serif"', "一")
          .catch(() => {});
        return prepareTitles();
      })
    : prepareTitles();
  void titles.then((drawn) =>
    drawn ? prepareGlass(element(".lcd")) : undefined,
  );
  prepareMemo();
  void soundsLoaded().then(registerServiceWorker);
  await entered;
}
