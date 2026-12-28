// Audio and canvas assets can share in-flight downloads. A slow line can
// take minutes for the sounds, so the page counts what has arrived.
interface Transfer {
  loaded: number;
  total: number;
}
const transfers = new Map<string, Transfer>();

/** How much of a file has arrived, from 0 to 1. */
export function arrived(url: string, estimatedBytes: number) {
  const file = transfers.get(url);
  if (!file) return 0;
  // Cached and streamed responses can omit Content-Length. Only the queue
  // knows when the last byte and the decoding step are both complete.
  return Math.min(0.99, file.loaded / (file.total || estimatedBytes));
}

async function countedResponse(
  url: string,
  priority: RequestPriority = "auto",
) {
  const response = await fetch(url, { priority });
  if (!response.ok || !response.body) throw Error("sound file unavailable");
  const file: Transfer = {
    loaded: 0,
    total: Number(response.headers.get("Content-Length")),
  };
  transfers.set(url, file);
  const counted = response.body.pipeThrough(
    new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
      transform(chunk, controller) {
        file.loaded += chunk.byteLength;
        controller.enqueue(chunk);
      },
    }),
  );
  return new Response(counted);
}

async function download(url: string, priority?: RequestPriority) {
  return (await countedResponse(url, priority)).arrayBuffer();
}

// A Blob can be shared with the worker and still be read here if it fails.
// Honour a preloaded buffer without fetching the package a second time.
export async function takePackage(url: string, priority?: RequestPriority) {
  if (ahead.has(url)) return new Blob([await takeFile(url)]);
  return (await countedResponse(url, priority)).blob();
}

const ahead = new Map<string, Promise<ArrayBuffer>>();
/** Fetches a file before its scene needs it. */
export function fetchAhead(url: string, priority?: RequestPriority) {
  const known = ahead.get(url);
  if (known) return known;
  const job = download(url, priority);
  ahead.set(url, job);
  // Ask again next time instead of repeating a failure.
  job.catch(() => {
    if (ahead.get(url) === job) ahead.delete(url);
  });
  return job;
}
export function forgetAhead(url: string) {
  ahead.delete(url);
}
/** Hands over a file, whether it is here, on its way or not yet asked for. */
export function takeFile(url: string) {
  const job = ahead.get(url) ?? download(url);
  // Decoding empties the buffer, so nobody else can have this one.
  ahead.delete(url);
  return job;
}

export const effectsURL = () =>
  globalThis.melslotFiles?.["cabinet.sfx"] ??
  new URL("../assets/cabinet.sfx", import.meta.url).href;
let deliver: (file: ArrayBuffer) => void;
/** The effects beyond the basic ones, once somebody has asked for them. */
export const effects = new Promise<ArrayBuffer>((resolve) => {
  deliver = resolve;
});
export const loadEffects = () => takeFile(effectsURL()).then(deliver);
