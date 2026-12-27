import { readFileSync } from "node:fs";
import { extname } from "node:path";
import { product, illustration } from "../../src/prizes/art.ts";
import { prizes } from "../../src/prizes/catalog.ts";

const types: Record<string, string> = {
  ".jpg": "jpeg",
  ".webp": "webp",
  ".svg": "svg+xml",
  ".png": "png",
};
// Only process the game's own product markup. A new asset format or a missing
// image must fail generation instead of leaving a broken thumbnail offline.
function embed(markup: string) {
  const result = markup.replaceAll(
    /src="\.\/(assets\/[^"]+)"/g,
    (_, path: string) => {
      const mime = types[extname(path)];
      if (!mime) throw Error("未対応の景品画像 " + path);
      const file = readFileSync(
        new URL("../../public/" + path, import.meta.url),
      );
      return (
        'src="data:image/' + mime + ";base64," + file.toString("base64") + '"'
      );
    },
  );
  if (
    !result.includes('src="data:image/') ||
    /src="(?!data:image)/.test(result)
  )
    throw Error("景品画像を埋め込めません " + markup);
  return result;
}

export function artwork() {
  return Object.fromEntries(
    prizes.map((item) => [
      item.id,
      {
        tint: item.tint,
        views: [
          embed(product(item)),
          ...(item.kind === "plush"
            ? [
                embed(illustration(item, "side")),
                embed(illustration(item, "back")),
              ]
            : []),
        ],
      },
    ]),
  );
}
export function productStyles() {
  return ["product", "strategy"]
    .map((file) =>
      readFileSync(
        new URL("../../src/prizes/" + file + ".css", import.meta.url),
        "utf8",
      ),
    )
    .join("\n");
}
