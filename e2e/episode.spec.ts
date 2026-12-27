import { test, expect } from "./fixtures.ts";
import { openDebug } from "./debug.ts";
import { listenForAudio } from "./observe.ts";

test("重い端末で最初のフレームが遅れても、表示中の字幕を取りこぼさない", async ({
  page,
}) => {
  await listenForAudio(page);
  await page.goto("/");
  await openDebug(page, "films");
  await page.evaluate(() => {
    const request = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback: FrameRequestCallback) => {
      const frame: FrameRequestCallback = (now) => {
        const film = document.querySelector<HTMLVideoElement>(".lcd > video");
        if (film && !film.hidden) {
          if (film.currentTime < 1.62) {
            request(frame);
            return;
          }
          // Hold the first late frame while the test reads the caption.
          film.pause();
        }
        callback(now);
      };
      return request(frame);
    };
  });
  await page.click('[data-preview="finale"]');
  // A slow decoder can take several seconds to reach the first late frame.
  await page.waitForFunction(() => {
    const film = document.querySelector<HTMLVideoElement>(".lcd > video");
    return film && !film.hidden && film.paused && film.currentTime >= 1.62;
  });
  await expect(page.locator("#filmLine")).toContainText("ナギ、あの曲さ");
  await expect
    .poll(() => page.evaluate(() => window.lines.map(([text]) => text)))
    .toContain("ナギ、あの曲さ……");
  await page.click(".lcd > video");
  await expect(page.locator("#filmLine")).toBeEmpty();
});
