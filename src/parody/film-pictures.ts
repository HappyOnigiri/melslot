import { pictureFile } from "../scene-loading.ts";

type Picture = ImageBitmap | HTMLImageElement;

async function unpack(file: Blob): Promise<Picture> {
  try {
    return await createImageBitmap(file, { premultiplyAlpha: "premultiply" });
  } catch {
    const image = new Image();
    const url = URL.createObjectURL(file);
    try {
      image.src = url;
      await image.decode();
      return image;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

function release(picture: Picture) {
  if ("close" in picture) picture.close();
}

/** Download in play order, but only keep the pixels of this lever and
 * the following one. A stalled later file must not hold up this turn. */
export function filmPictures(
  paths: Record<string, string>,
  turns: string[][],
  first: number,
) {
  const images: Record<string, Picture> = {};
  const files = new Map<string, Promise<Blob | undefined>>();
  for (const key of new Set(turns.slice(first - 1).flat())) {
    const priority = turns[first - 1].includes(key) ? "high" : "low";
    files.set(
      key,
      pictureFile(paths[key], priority).catch(() => undefined),
    );
  }

  let closed = false;
  const pending = new Map<string, Promise<void>>();
  function prepare(key: string) {
    const known = pending.get(key);
    if (known) return known;
    const job = files.get(key)!.then(async (file) => {
      if (!file || pending.get(key) !== job) return;
      const picture = await unpack(file).catch(() => undefined);
      if (!picture) return;
      if (pending.get(key) === job) images[key] = picture;
      else release(picture);
    });
    pending.set(key, job);
    return job;
  }

  function keep(keys: string[]) {
    for (const key of pending.keys()) {
      if (keys.includes(key)) continue;
      pending.delete(key);
      if (images[key]) release(images[key]);
      delete images[key];
    }
  }

  return {
    images,
    ready(turn: number) {
      const current = turns[turn - 1];
      keep(current);
      return Promise.all(current.map(prepare));
    },
    warmNext(turn: number) {
      if (!closed) for (const key of turns[turn] ?? []) void prepare(key);
    },
    close() {
      closed = true;
      keep([]);
    },
  };
}
