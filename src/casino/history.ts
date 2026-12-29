import HistoryWorker from "./history-worker.ts?worker&inline";
import { prepareFloor } from "./floors.ts";
import { localDay, type Floor } from "./rules.ts";

let worker: Worker | undefined;
let visit = 0;
let cancel: (() => void) | undefined;

// Keep the reel caches between visits. The worker receives no saved game.
export async function historyForVisit(active: () => boolean) {
  cancel?.();
  try {
    const host = (worker ??= new HistoryWorker());
    return await new Promise<Floor | undefined>((resolve, reject) => {
      const id = ++visit;
      const timer = setInterval(() => {
        if (!active()) cancel?.();
      }, 100);
      function finish() {
        clearInterval(timer);
        cancel = undefined;
        host.onmessage = host.onerror = host.onmessageerror = null;
      }
      cancel = () => {
        finish();
        host.postMessage(0);
        resolve(undefined);
      };
      host.onmessage = ({
        data,
      }: MessageEvent<{ id: number; floor: Floor | null }>) => {
        if (data.id !== id) return;
        finish();
        if (data.floor) resolve({ ...data.floor, day: localDay() });
        else reject();
      };
      function failed(event: Event) {
        event.preventDefault();
        finish();
        reject();
      }
      host.onerror = failed;
      host.onmessageerror = failed;
      host.postMessage(id);
    });
  } catch {
    // Local files and restrictive browser settings can block worker creation.
    worker = undefined;
    return active() ? prepareFloor(active) : undefined;
  }
}
