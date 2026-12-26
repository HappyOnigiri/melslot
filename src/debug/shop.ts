import { $, element } from "../dom.ts";
import type { GameState } from "../engine/types.ts";
import { unlockGames } from "../skills/progress.ts";
import { initial } from "../engine/game.ts";
import { unlockMedals, unlockShop } from "../prizes/collection.ts";
import { introduceShop } from "../prizes/introduction.ts";
import { showShop } from "../prizes/screen.ts";

export type PreviewDialog = (
  title: string,
  html: string,
  page?: "shop",
) => void;

// Ending a film can synchronously open a pending real lesson. Never let
// that lesson appear in response to a request for a practice exchange.
export function refreshShopPreview(s: GameState) {
  const waiting =
    !!s.prizes?.tutorial || (s.games >= unlockGames && !s.skills?.introduced);
  $("previewShop").toggleAttribute("disabled", waiting);
  $("shopPreviewWait").hidden = !waiting;
}

// Keep both the lesson and any exchanges off the player's cabinet, even mid-spin.
export function previewShop(dialog: PreviewDialog) {
  const sample = initial();
  sample.coins = unlockMedals;
  unlockShop(sample);
  const save = () => Promise.resolve(true);
  const sync = () => false;
  introduceShop(sample, dialog, save, sync, () => {
    showShop({
      state: () => sample,
      show: (html) => {
        dialog("景品交換所", html, "shop");
        if ($("panel").dataset.page === "shop")
          element(".bar h2", $("shopScreen")).textContent = "試写中";
      },
      save,
      sync,
    });
  });
}
