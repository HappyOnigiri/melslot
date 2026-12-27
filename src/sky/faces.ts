import type { Painter } from "./gl.ts";
import { createFace, type Face, type FaceStyle } from "./lettering.ts";

const sign = '"Melslot Sign"';
/** Everything a zone writes. Its faces carry exactly these letters. */
export type Words = {
  title: string;
  /** Written in the face of the title, next to TOTAL. */
  labels: string;
  /** Instructions shown under the gold title on entry. */
  instructions?: string;
  saved: string;
};
/** For a stage that shows nothing but medals. */
export const wordless: Words = { title: "", labels: "", saved: "" };

const foil = {
  em: 150,
  edges: [
    [0.076, "#fff8d0"],
    [0.054, "#331039"],
  ],
  depth: [0.035, "#331039"],
} as const;

const goldFoil = {
  ...foil,
  fill: [
    [0, "#fffbe0"],
    [0.45, "#ffdd45"],
    [0.51, "#f6810d"],
    [1, "#ffd837"],
  ],
} as const;

const styles = {
  label: {
    family: sign,
    letters: ({ title, labels }) => title && title + labels + "TOTAL",
    em: 120,
    fill: [
      [0, "#ffffff"],
      [0.5, "#d3f6ff"],
      [0.53, "#6bd6ff"],
      [1, "#1a7bea"],
    ],
    edges: [
      [0.125, "#05204f"],
      [0.06, "#ffffff"],
    ],
    space: 0.13,
    gloss: 0.2,
  },
  gold: {
    ...goldFoil,
    family: sign,
    letters: ({ title, instructions }) => (instructions ? title : ""),
    space: 0.075,
  },
  instruction: {
    ...foil,
    family: "RocknRoll",
    letters: ({ instructions }) => instructions ?? "",
    fill: [
      [0, "#ffffff"],
      [1, "#ffe981"],
    ],
    slant: 0.0832,
    space: 0.024,
  },
  revival: {
    ...goldFoil,
    family: "RocknRoll",
    letters: ({ saved }) => saved,
    slant: 0.0832,
    space: 0.024,
  },
} as const satisfies Record<
  string,
  Omit<FaceStyle, "letters"> & { letters: (words: Words) => string }
>;
export type FaceName = keyof typeof styles;
export type Faces = Partial<Record<FaceName, Face>>;

export async function createFaces(
  painter: Painter,
  faces: Faces,
  words: Words,
) {
  const names = ["label", "gold", "instruction", "revival"] as const;
  await Promise.allSettled(
    names.map(async (name) => {
      const { letters: list, ...style } = styles[name];
      const letters = list(words);
      if (!letters) return;
      const face = await createFace(painter, { ...style, letters });
      if (!painter.lost) faces[name] = face;
    }),
  );
}
