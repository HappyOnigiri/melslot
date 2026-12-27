import { $, type Action } from "../dom.ts";
import type { GameState, Spin, Verdict } from "../engine/types.ts";
import { photos } from "./catalog.ts";
import { albumOf, collect, collectionGoals } from "./progress.ts";
import { arrivals, finalPhoto, judgeGoals, stampShown } from "./goals.ts";
import { markUnread, showAlbum } from "./view.ts";

export function installAlbum(host: {
  state: () => GameState;
  show: (html: string) => void;
  sync: () => boolean;
  save: Action;
}) {
  const key = $("album"),
    notice = $("albumNotice");
  let pending: number[] = [];
  let timer: number | undefined;
  // The super session starts with the ordinary title. Keep its photo
  // hidden until the same instant as the crown, including reduced motion.
  const turn = new MutationObserver(() => paint(false));
  function hide() {
    turn.disconnect();
    clearTimeout(timer);
    notice.hidden = true;
  }
  function open(focus?: number) {
    if (key.disabled || host.sync()) return;
    hide();
    showAlbum(host.state(), host.show, host.save, host.sync, focus);
  }
  key.onclick = () => open();
  function record(ids: readonly number[]) {
    const added = collect(host.state(), ids);
    if (!added.length) return false;
    pending.push(...added);
    markUnread(host.state());
    return true;
  }
  function paint(blocked: boolean) {
    if (blocked || document.hidden || $("panel").open || $("cabinet").inert) {
      hide();
      return;
    }
    if (!pending.length) return;
    turn.disconnect();
    if (pending.includes(37)) {
      const crown = document.querySelector(
        '#awardArt [data-title="superSession"] b[aria-hidden="true"]',
      );
      if (crown) {
        turn.observe(crown, { attributeFilter: ["aria-hidden"] });
        return;
      }
    }
    const [first, ...more] = pending;
    const p = photos.get(first)!;
    pending = [];
    hide();
    notice.innerHTML =
      `<i><img alt="" src="${p.image}"></i><b>${p.title}</b>` +
      (more.length ? "<em>＋" + more.length + "</em>" : "");
    notice.setAttribute(
      "aria-label",
      "実績解除　" +
        p.title +
        (more.length ? "、ほか" + more.length + "件" : "") +
        "。実績アルバムを開く",
    );
    notice.onclick = () => open(first);
    notice.hidden = false;
    timer = window.setTimeout(hide, 2000);
  }
  function restore(checkGoals = true) {
    pending = [];
    hide();
    const s = host.state();
    markUnread(s);
    if (!checkGoals) return;
    const ids = collectionGoals(s);
    if (
      !s.spin &&
      !s.scene &&
      !s.verdict &&
      !s.bonusResult &&
      !s.bonusNotice &&
      !s.resultNotice &&
      s.mode === "normal" &&
      !s.cue &&
      !s.parody
    )
      ids.push(...arrivals(s));
    if (record(ids)) host.save();
  }
  function lever(result: Verdict | null, amount: number | undefined) {
    const s = host.state();
    if (s.album) delete s.album.finishing;
    if (s.spin && stampShown(result)) s.spin.albumStamp = true;
    const ids = arrivals(s);
    if (amount) ids.push(amount);
    record(ids);
  }
  function settled(
    spin: Spin,
    manualScenes: number[] | undefined,
    playing: boolean,
  ) {
    const s = host.state();
    if (spin.repeat && (s.finaleDrive || s.judge?.drive))
      albumOf(s).repeat = true;
    if (!manualScenes) return;
    const photo = finalPhoto(s);
    if (photo) {
      if (playing) albumOf(s).finishing = true;
      else manualScenes.push(photo);
    }
    // A golden chest has not shown its prize yet at the third stop.
    record(manualScenes.filter((id) => id !== 91));
  }
  function finished() {
    const s = host.state();
    if (!s.album?.finishing) return;
    delete s.album.finishing;
    const id = finalPhoto(s);
    if (id && record([id])) host.save();
  }
  return {
    restore,
    paint,
    lever,
    settled,
    finished,
    gift: () => {
      if (record([91])) {
        host.save();
        paint(false);
      }
    },
    purchases: () => record(collectionGoals(host.state())),
    judge: (manual: boolean) => record(judgeGoals(host.state(), manual)),
  };
}
