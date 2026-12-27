import { backstage, debugBuild } from "./build.ts";
import { debugPreferences } from "./debug/preferences.ts";
import type { Levels, Snapshot, GameState } from "./engine/types.ts";
import { restoreQuality } from "./picture-quality.ts";
import { restoreGameState } from "./save-state.ts";
import { openRecord, sealRecord } from "./save-codec.ts";

export const key = "melslot.v3";
export const fallback = key + ".backup";
// Only a literal false mutes audio in imported JSON.
const unmuted = (value: unknown) => value !== false;

export function capture(
  s: GameState,
  sound: boolean,
  levels: Levels,
  quality: Snapshot["quality"],
  debug: Snapshot["debug"],
): Snapshot {
  // A resumed spin starts at the real reels, without replaying the outgoing scene.
  const state = s.spin && s.scene ? { ...s, scene: undefined } : s;
  return { backstage, s: state, sound, levels, quality, debug };
}

function decode(raw: string | null) {
  if (!raw) throw Error("missing save");
  return normalize(JSON.parse(openRecord(raw, "save", debugBuild)));
}
function normalize(saved: Snapshot): Snapshot {
  const allowDebug = debugBuild || saved?.backstage === true;
  if (!allowDebug && saved?.debug !== undefined) throw Error("local save");
  const s = restoreGameState(saved?.s, allowDebug);
  const levels: Partial<Levels> = {};
  for (const k of ["fx", "music"] as const) {
    const v = saved.levels?.[k];
    if (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 100)
      levels[k] = v;
  }
  return {
    s,
    levels,
    sound: unmuted(saved.sound),
    quality: restoreQuality(saved.quality),
    ...(saved.backstage === true ? { backstage: true } : {}),
    ...(allowDebug ? { debug: debugPreferences(saved) } : {}),
  };
}
export function restore(
  store: Pick<Storage, "getItem">,
  raw = store.getItem(key),
) {
  if (!raw && !store.getItem(fallback)) return null;
  try {
    return decode(raw);
  } catch {
    const recovered = decode(store.getItem(fallback));
    return { ...recovered, recovered: true };
  }
}
export function persist(store: Pick<Storage, "setItem">, data: Snapshot) {
  const raw = sealRecord(JSON.stringify(data), "save", debugBuild);
  // Store the current spin independently so a bad primary entry can't reroll it.
  writeRecord(store, raw);
  return raw;
}

function writeRecord(store: Pick<Storage, "setItem">, raw: string) {
  store.setItem(key, raw);
  try {
    store.setItem(fallback, raw);
  } catch {
    /* The primary write succeeded. */
  }
}

// A lone tab keeps the write lock so it can save before the next input or
// reload. When another tab needs it, both use the ordinary per-write queue.
export function browserWrites() {
  const locks = navigator.locks;
  if (!locks || typeof BroadcastChannel === "undefined") return locks;
  const channel = new BroadcastChannel(key);
  let release: (() => void) | undefined;
  const yieldLock = () => {
    release?.();
    release = undefined;
  };
  channel.onmessage = yieldLock;
  window.addEventListener("pagehide", yieldLock);
  function acquire() {
    return new Promise<void>((started) => {
      void locks
        .request(key, { ifAvailable: true }, (lock) => {
          started();
          if (!lock || document.hidden) return Promise.resolve();
          return new Promise<void>((resolve) => {
            release = resolve;
          });
        })
        .catch(() => started());
    });
  }
  let ready = acquire();
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) yieldLock();
    else ready = acquire();
  });
  const request = (name: string, write: () => boolean) => {
    if (release) return write();
    channel.postMessage(null);
    return locks.request(name, write);
  };
  return {
    request: (name: string, write: () => boolean) =>
      release ? write() : ready.then(() => request(name, write)),
  };
}

// Each tab tracks the exact primary record it last loaded or wrote.
export function tabSave(
  storage: () => Pick<Storage, "getItem" | "setItem">,
  locks?: {
    request: (name: string, write: () => boolean) => boolean | Promise<boolean>;
  },
) {
  let lastRecord: string | null = null;
  let generation = 0;
  return {
    load(onlyChanged = false) {
      const store = storage();
      const raw = store.getItem(key);
      if (onlyChanged && (!raw || raw === lastRecord)) return null;
      // A rejected startup record still identifies the data this tab saw.
      // A subsequent new game may replace it if no other tab has written.
      if (!onlyChanged) lastRecord = raw;
      const saved = restore(store, raw);
      if (!saved || (onlyChanged && saved.recovered)) return null;
      lastRecord = raw;
      generation++;
      return saved;
    },
    async save(data: Snapshot) {
      // Capture this action before another input can mutate its state.
      const raw = sealRecord(JSON.stringify(data), "save", debugBuild);
      const current = generation;
      const write = () => {
        const store = storage();
        if (current !== generation || store.getItem(key) !== lastRecord)
          return false;
        // Keep the last recognized record on a failed primary write.
        writeRecord(store, raw);
        lastRecord = raw;
        return true;
      };
      return locks ? locks.request(key, write) : write();
    },
  };
}

export function writeTransfer(snapshot: Snapshot) {
  return sealRecord(JSON.stringify(snapshot), "transfer", debugBuild);
}
export function readTransfer(text: string) {
  return normalize(JSON.parse(openRecord(text, "transfer", debugBuild)));
}
