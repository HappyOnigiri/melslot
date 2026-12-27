import { backstage } from "../build.ts";
import { $, element, type Action, type Dialog } from "../dom.ts";
import { score } from "../share/score.ts";
import type { DebugPreferences } from "./preferences.ts";
import { queueMilestone } from "../share/milestones.ts";
import { initial } from "../engine/game.ts";
import {
  graphInterval,
  graphLimit,
  medalDifference,
  wager,
} from "../engine/medals.ts";
import type { GameState } from "../engine/types.ts";
import { drawScenery } from "../scenery.ts";
import { fallback, persist } from "../storage.ts";
import { recentKey } from "./recent.ts";
import { waitKey } from "./wait.ts";

const games = (n: number) => n.toLocaleString("ja-JP") + "G";

function canAddGames(current: number, amount: number) {
  // Leave room for subsequent spins and for totals expressed in medals.
  return (
    Number.isSafeInteger(amount) &&
    amount > 0 &&
    Number.isSafeInteger((current + amount) * wager)
  );
}

export function addGames(s: GameState, amount: number) {
  if (s.casino?.normal || !canAddGames(s.games, amount)) return false;
  const total = s.games + amount;
  // Keep existing graph points at their original game numbers and the
  // duration of an ongoing live unchanged. No wagers or draws take place.
  const points =
    Math.floor(total / graphInterval) - Math.floor(s.games / graphInterval);
  if (points) {
    const flat = Array<number>(Math.min(graphLimit, points)).fill(
      medalDifference(s),
    );
    s.graph = s.graph.concat(flat).slice(-graphLimit);
  }
  if (s.live) s.live.game += amount;
  if (s.scene?.readout?.live) s.scene.readout.live.game += amount;
  // The next lever reveals these entries. Keep them on the current game
  // so the data panel cannot reveal a win early.
  if (s.scene?.readout) {
    for (const row of s.history) if (row.g === s.games) row.g = total;
    for (const run of s.lives) if (run.end === s.games) run.end = total;
  }
  s.games = total;
  queueMilestone(s);
  return true;
}

function resetData(clearSelection: Action) {
  const s = initial();
  s.scenery = drawScenery(s.daily.place);
  // Discard the old backup even if the fresh backup cannot be written.
  // Writing a fresh primary also notifies other tabs of the new game.
  localStorage.removeItem(fallback);
  persist(localStorage, { backstage, s, levels: {}, sound: true });
  localStorage.removeItem(recentKey);
  localStorage.removeItem(waitKey);
  clearSelection();
  location.reload();
}

export function setupDataDebug(
  host: { state: () => GameState; dialog: Dialog; save: Action },
  preferences: DebugPreferences,
  clearSelection: Action,
  commit: Action,
) {
  $("editPost").onclick = () => {
    host.dialog(
      "Xポストの本文を編集",
      `<form id="postForm">
        <p>すべての投稿でこの本文を使います。成績が変わっても本文は固定されます。</p>
        <label for="postText">投稿本文</label>
        <textarea id="postText" rows="12" required></textarea>
        <button type="submit" id="applyPost" class="primary">本文を保存</button>
        <button type="button" id="resetPost">自動生成に戻す</button>
      </form>`,
    );
    if (!$("panel").open || !document.getElementById("postForm")) return;
    const field = element(HTMLTextAreaElement, "#postText");
    const submit = element(HTMLButtonElement, "#applyPost");
    const generated = score(structuredClone(host.state())).text;
    field.value = preferences.postText ?? generated;
    field.oninput = () => {
      submit.disabled = !field.value.trim();
    };
    const finish = () => {
      $("panel").close();
      host.save();
    };
    $("postForm").onsubmit = (event) => {
      event.preventDefault();
      if (!field.value.trim()) return;
      preferences.postText = field.value;
      finish();
    };
    $("resetPost").onclick = () => {
      delete preferences.postText;
      finish();
    };
  };
  $("addGames").onclick = () => {
    host.dialog(
      "総回転数を追加",
      `<form id="gameCountForm" novalidate>
        <p>総回転数だけを増やします。抽選は行わず、天井までのゲーム数やメダルは変わりません。</p>
        <label for="gameAmount">追加するゲーム数</label>
        <div class="game-amount"><input id="gameAmount" inputmode="numeric" value="200" autocomplete="off" required>G</div>
        <div class="game-presets">${[50, 100, 200, 1000]
          .map(
            (n) =>
              `<button type="button" data-games="${n}">${games(n)}</button>`,
          )
          .join("")}</div>
        <output id="nextGames" for="gameAmount" aria-live="polite"></output>
        <button type="submit" id="applyGames" class="primary">追加する</button>
      </form>`,
    );
    if (!$("panel").open) return;
    const field = element(HTMLInputElement, "#gameAmount");
    const submit = element(HTMLButtonElement, "#applyGames");
    function preview() {
      const current = host.state().games;
      const amount = Number(field.value);
      const valid = /^\d+$/.test(field.value) && canAddGames(current, amount);
      submit.disabled = !valid;
      $("nextGames").textContent = valid
        ? games(current) + " → " + games(current + amount)
        : "追加できる正の整数を入力してください。";
      return valid;
    }
    for (const button of $("gameCountForm").querySelectorAll<HTMLButtonElement>(
      "[data-games]",
    ))
      button.onclick = () => {
        field.value = button.dataset.games!;
        preview();
      };
    field.oninput = preview;
    $("gameCountForm").onsubmit = (event) => {
      event.preventDefault();
      if (!preview() || !addGames(host.state(), Number(field.value))) return;
      commit();
      $("panel").close();
    };
    preview();
  };

  $("resetData").onclick = () => {
    host.dialog(
      "データの完全リセット",
      `<div id="resetDataConfirm">
        <p>このブラウザの遊技を最初からやり直します。総回転数、メダル、履歴、スキル、各種設定と予備データをすべて初期化します。${backstage ? "バックステージパスは残ります。" : ""}</p>
        <p><strong>この操作は元に戻せません。</strong></p>
        <p role="alert" id="resetError" hidden></p>
        <button type="button" id="cancelDataReset">キャンセル</button>
        <button type="button" id="confirmDataReset">完全にリセットする</button>
      </div>`,
    );
    if (!$("panel").open) return;
    $("cancelDataReset").onclick = () => $("panel").close();
    $("confirmDataReset").onclick = () => {
      try {
        resetData(clearSelection);
      } catch {
        $("resetError").hidden = false;
        $("resetError").textContent =
          "保存先にアクセスできません。ブラウザの保存設定を確認してください。";
      }
    };
    $("cancelDataReset").focus();
  };
}
