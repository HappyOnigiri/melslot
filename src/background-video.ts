import { $ } from "./dom.ts";
import { asset } from "./files.ts";

// Background clips own their element. Release its decoder before it leaves.
export function releaseVideo(video: HTMLVideoElement) {
  video.onplaying = video.onended = video.onerror = null;
  video.pause();
  video.removeAttribute("src");
  video.load();
  video.remove();
}

// A silent loop behind the game that is never part of the save. Its frame
// zero is also the LCD still, so a slow load, a missing codec or a reload
// shows the same picture.
export function backgroundLoop(name: string, path: string) {
  let loop: HTMLVideoElement | null = null;
  let broken = false;
  let timer: ReturnType<typeof setInterval> | undefined;
  function stopWatching() {
    clearInterval(timer);
    timer = undefined;
  }
  return (visible: boolean, paused: boolean) => {
    if (!visible) {
      stopWatching();
      if (loop) releaseVideo(loop);
      loop = null;
      broken = false;
      return undefined;
    }
    if (broken) return undefined;
    if (!loop) {
      const video = document.createElement("video");
      video.defaultMuted = true;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = "auto";
      video.setAttribute("aria-hidden", "true");
      video.className = name;
      video.onerror = () => {
        if (loop !== video) return;
        stopWatching();
        releaseVideo(video);
        loop = null;
        broken = true;
      };
      video.src = asset(path);
      $("backdrop").append(video);
      loop = video;
    }
    if (paused) {
      stopWatching();
      loop.pause();
    } else {
      const video = loop;
      if (video.paused) video.play().catch(() => {});
      if (!timer) {
        // WebKit can report playing after a loop seek while its clock
        // stays at the first frame, even with the whole clip buffered.
        let previous: number | undefined;
        timer = setInterval(() => {
          if (video.paused || video.readyState < 2 || video.seeking) {
            previous = undefined;
            return;
          }
          if (video.currentTime === previous) {
            previous = undefined;
            video.load();
            video.play().catch(() => {});
          } else previous = video.currentTime;
        }, 1200);
      }
    }
    return loop;
  };
}
