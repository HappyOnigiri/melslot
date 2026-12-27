import { photos } from "../album/catalog.ts";
import { progress } from "../album/progress.ts";
import type { GameState } from "../engine/types.ts";

export function canClaimPass(s: GameState) {
  // Check current collections too: achievements survive catalog additions.
  return (
    s.album?.unlocked.length === photos.size &&
    [45, 46].every((id) => {
      const [count, total] = progress(s, id)!;
      return count === total;
    })
  );
}
