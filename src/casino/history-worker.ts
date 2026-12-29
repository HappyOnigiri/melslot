import { prepareFloor } from "./floors.ts";

// A new visit replaces the previous one, even if its simulation is mid-slice.
let visit = 0;
self.onmessage = async ({ data }: MessageEvent<number>) => {
  visit = data;
  if (!data) return;
  try {
    const floor = await prepareFloor(() => visit === data);
    if (visit === data) self.postMessage({ id: data, floor });
  } catch {
    if (visit === data) self.postMessage({ id: data, floor: null });
  }
};
