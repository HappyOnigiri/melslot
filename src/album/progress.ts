import type { GameState } from "../engine/types.ts";
import { lastTurn } from "../engine/parody.ts";
import { photos } from "./catalog.ts";
import { skills } from "../skills/catalog.ts";
import { levelOf } from "../skills/progress.ts";
import { prizes } from "../prizes/catalog.ts";

export interface Album {
  unlocked: number[];
  unread: number[];
  // A repeat can cross a finale before the next LIVE JUDGE.
  repeat?: true;
  // The player stopped all reels before the last parody cut arrived.
  finishing?: true;
}

export function restoreAlbum(s: GameState, saved?: Album) {
  if (saved === undefined) return;
  const valid = (ids: number[]) =>
    Array.isArray(ids) &&
    ids.length <= photos.size &&
    new Set(ids).size === ids.length &&
    ids.every((id) => photos.has(id));
  if (
    !saved ||
    !valid(saved.unlocked) ||
    !valid(saved.unread) ||
    !saved.unread.every((id) => saved.unlocked.includes(id)) ||
    (saved.finishing !== undefined && !Object.is(saved.finishing, true)) ||
    (saved.repeat !== undefined && !Object.is(saved.repeat, true))
  )
    throw Error("invalid album");
  s.album = { unlocked: saved.unlocked, unread: saved.unread };
  if (saved.finishing && !s.spin && s.parody && lastTurn(s.parody))
    s.album.finishing = true;
  if (
    saved.repeat &&
    (s.judge?.drive || (s.mode === "finale" && s.finaleDrive))
  )
    s.album.repeat = true;
}
export function albumOf(s: GameState): Album {
  return (s.album ??= { unlocked: [], unread: [] });
}
export function unlocked(s: GameState, id: number) {
  return !!s.album?.unlocked.includes(id);
}
export function collect(s: GameState, ids: readonly number[]) {
  const added: number[] = [];
  for (const id of ids) {
    if (unlocked(s, id)) continue;
    const album = albumOf(s);
    album.unlocked.push(id);
    album.unread.push(id);
    added.push(id);
  }
  return added;
}
export function progress(
  s: GameState,
  id: number,
): [number, number] | undefined {
  if (id === 45)
    return [
      skills.filter(
        (skill) =>
          levelOf(s.casino?.normal ?? s, skill.id) === skill.levels.length,
      ).length,
      skills.length,
    ];
  if (id === 46)
    return [
      prizes.filter((p) => s.prizes?.owned.includes(p.id)).length,
      prizes.length,
    ];
  return undefined;
}
export function collectionGoals(s: GameState) {
  const ids: number[] = [];
  if (s.loan > 0) ids.push(137);
  if (s.skills && skills.some((skill) => levelOf(s, skill.id) > 0))
    ids.push(16);
  if (s.prizes?.owned.length) ids.push(18);
  for (const id of [45, 46]) {
    if (unlocked(s, id)) continue;
    const [count, total] = progress(s, id)!;
    if (count === total) ids.push(id);
  }
  return ids;
}
