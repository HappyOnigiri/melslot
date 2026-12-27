import { adventures } from "./adventures.ts";
import { conversations } from "./conversations.ts";
import { asset } from "../files.ts";

export interface Photo {
  id: number;
  title: string;
  goal: string;
  image: string;
  who: string;
  face: number;
  memory: string;
}

// IDs belong to the save format. Reordering the book never renumbers a photo.
export const photos = new Map<number, Photo>();
for (const [id, title, goal, file, who, face, memory] of [
  ...adventures,
  ...conversations,
]) {
  photos.set(id, {
    id,
    title,
    goal,
    image: asset("assets/" + file),
    who,
    face,
    memory,
  });
}
