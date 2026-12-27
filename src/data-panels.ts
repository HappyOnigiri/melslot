import type { Action, DataDialog } from "./dom.ts";
import type { GameState, Snapshot } from "./engine/types.ts";
import { showStats } from "./panels.ts";
import type { Post } from "./share/score.ts";
import { installShare } from "./share/view.ts";
import { displayedScene } from "./scene-view.ts";
import type { installCabinetPanel } from "./cabinet-panel.ts";
import { transferPanel } from "./transfer.ts";

export function installDataPanels(host: {
  state: () => GameState;
  dialog: ReturnType<typeof installCabinetPanel>;
  save: Action;
  sync: () => boolean;
  post: () => Post | undefined;
  snapshot: () => Snapshot;
  confirm: (next: Snapshot) => Promise<boolean>;
}) {
  const dialog: DataDialog = (title, html, back) =>
    host.dialog(title, html, "data", back);
  function data() {
    showStats(displayedScene(host.state()), dialog, () =>
      transferPanel(host.snapshot, dialog, host.confirm, data),
    );
  }
  const share = installShare(
    host.state,
    dialog,
    host.sync,
    host.save,
    host.post,
  );
  return { data, share };
}
