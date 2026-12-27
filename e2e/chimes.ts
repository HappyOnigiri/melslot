import type { Page } from "@playwright/test";
import { expect } from "./fixtures.ts";
import { cues } from "../src/sample-bank.ts";

declare global {
  interface Window {
    chimes: {
      name: (sample: AudioBuffer) => string | undefined;
      played: string[];
      beforeAttack: number[];
      muted: boolean;
    };
  }
}

// Use the same decoded samples as the playback trace, including any
// replacement buffer created when the decoder retains MP3 padding.
export function observeChimes() {
  const log: Window["chimes"] = (window.chimes = {
    name: (buffer) => window.takes.name(buffer),
    played: [],
    beforeAttack: [],
    muted: true,
  });
  const sounds = new Set([
    "bell",
    "orderBell",
    "melon",
    "cherry",
    "practiceBlue",
    "fullCombo",
    "practiceRed",
  ]);
  const source = AudioBufferSourceNode.prototype;
  source.start = new Proxy(Reflect.get(source, "start"), {
    apply(fn, node: AudioBufferSourceNode, args: number[]) {
      const sample = node.buffer;
      const cue = sample && log.name(sample);
      if (sample && cue && sounds.has(cue)) {
        const output = node.context.destination;
        log.muted &&= output instanceof GainNode && output.gain.value === 0;
        log.played.push(cue);
        const first = Math.min(
          ...Array.from({ length: sample.numberOfChannels }, (_, channel) => {
            const index = sample
              .getChannelData(channel)
              .findIndex((v) => Math.abs(v) >= 0.005);
            return index < 0 ? Infinity : index;
          }),
        );
        log.beforeAttack.push(first / sample.sampleRate - (args[1] ?? 0));
      }
      return Reflect.apply(fn, node, args);
    },
  });
}

export async function readyChimes(page: Page) {
  const expected = [
    "bell",
    "cherry",
    "dialogue",
    "fullCombo",
    "hotDialogue",
    "melon",
    "orderBell",
    "practiceBlue",
    "practiceRed",
  ];
  // The later cues arrive in the separate effects pack, even on a reload.
  const keys = cues.filter((key) => expected.includes(key));
  await expect
    .poll(
      async () =>
        page.evaluate(
          (names) =>
            names.filter((key) => {
              const sample = window.takes.decoded[key];
              return (
                sample?.rate === 44100 &&
                sample.channels === (key === "dialogue" ? 1 : 2)
              );
            }),
          keys,
        ),
      { timeout: 20000 },
    )
    .toEqual(keys);
  expect(keys).toHaveLength(expected.length);
}

export async function expectChimes(page: Page, ...expected: string[]) {
  const log = await page.evaluate(() => {
    const { played, muted, beforeAttack } = window.chimes;
    return { played, muted, beforeAttack };
  });
  expect(log.played).toEqual(expected);
  expect(log.muted).toBe(true);
  // Playback skips to 1 ms before the attack, or to the very top of a clip
  // that attacks sooner than that.
  for (const time of log.beforeAttack) {
    expect(time).toBeGreaterThanOrEqual(0);
    expect(time).toBeLessThan(0.00105);
  }
}
