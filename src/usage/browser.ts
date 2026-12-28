import { debugBuild, debugEnabled } from "../build.ts";
import { photos } from "../album/catalog.ts";
import type { GameState } from "../engine/types.ts";
import { totalGames } from "../share/milestones.ts";
import { tracker } from "./tracker.ts";

function goals(s: GameState) {
  const album = s.album?.unlocked ?? [];
  const has = (id: number) => album.includes(id);
  // Keep bit positions in sync with goalNames. No album or save leaves the device.
  return [
    [44, 12, 13, 38, 14].some(has),
    has(11) || has(52),
    has(14),
    has(15),
    s.casino?.inside !== undefined,
    has(45),
    has(46),
    album.length === photos.size,
  ].reduce((bits, hit, i) => bits | (Number(hit) << i), 0);
}

function install() {
  if (
    debugBuild ||
    globalThis.melslotFiles ||
    globalThis.location?.origin !== "https://melslot.vercel.app"
  )
    return undefined;
  const data = tracker({
    storage: () => localStorage,
    now: Date.now,
    uuid: () => crypto.randomUUID(),
    send: async (report) =>
      (
        await window.fetch("/api/play", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(report),
          keepalive: true,
          credentials: "omit",
          referrerPolicy: "no-referrer",
          redirect: "error",
        })
      ).status === 204,
  });
  const flush = () => void data.flush();
  const leave = () => {
    data.pause();
    flush();
  };
  window.addEventListener("pagehide", leave);
  window.addEventListener("online", flush);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) leave();
  });
  setInterval(flush, 60000);
  flush();
  return {
    ...data,
    settled(s: GameState, auto: boolean) {
      if (!debugEnabled)
        data.finish(auto, Math.max(0, totalGames(s) - 1), goals(s));
    },
  };
}

export const usage = install();

export function usageSetting() {
  const preview = debugBuild && !globalThis.melslotFiles;
  if (!usage && !preview) return "";
  return (
    "<h3>プライバシー</h3>" +
    (preview
      ? '<p class="hint">開発版では遊技データを送信しません。以下は公開版の設定です。</p>'
      : "") +
    `<label class="switch">匿名の遊技集計に協力する<input id="usage" type="checkbox"${preview ? " disabled" : ""}></label>` +
    '<p class="hint">遊ばれ方を知るため、ブラウザごとのランダムなIDと日別の手動・自動のゲーム数、遊技時間、達成状況、集計前のゲーム数を送ります。オフにすると未送信分と端末の集計IDを消し、送信を停止します。</p>'
  );
}
export function bindUsage() {
  const input = document.querySelector<HTMLInputElement>("#usage");
  if (!input || !usage) return;
  input.checked = usage.enabled();
  input.onchange = () => {
    if (!usage.setEnabled(input.checked)) {
      input.checked = usage.enabled();
      input
        .closest("label")
        ?.insertAdjacentText(
          "afterend",
          "集計設定をこの端末に保存できませんでした。",
        );
    }
  };
}
