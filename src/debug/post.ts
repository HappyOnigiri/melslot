import { $, element, type Action, type Dialog } from "../dom.ts";
import type { GameState } from "../engine/types.ts";
import { isExpression, moods } from "../expression.ts";
import { postFields, gamePost, validPost } from "../share/score.ts";
import type { DebugPreferences } from "./preferences.ts";

const faces = [
  "会話",
  "真剣",
  "驚き",
  "喜び",
  "照れ",
  "疑問",
  "慌てる",
  "得意げ",
  "ため息",
  "いたずら",
  "悲しみ",
  "笑い",
];

function numberField(
  id: string,
  label: string,
  min: number,
  max: number,
  value?: number,
) {
  return `<label for="post-${id}">${label}</label>
    <input id="post-${id}" type="number" min="${min}" max="${max}" step="1"
      value="${value ?? ""}" ${id === "live" ? "" : "required"}>`;
}

export function setupPost(
  host: {
    state: () => GameState;
    dialog: Dialog;
    save: Action;
    previewPost: Action;
  },
  preferences: DebugPreferences,
) {
  $("editPost").onclick = () => {
    const post = preferences.post ?? gamePost(structuredClone(host.state()));
    const max = Number.MAX_SAFE_INTEGER;
    host.dialog(
      "Xポストを作成",
      `<form id="postForm">
        <p>入力した成績で本文と画像を作ります。遊技記録は変わりません。</p>
        <div class="post-fields">
          ${numberField("net", "累計収支（枚）", -max, max, post.net)}
          ${numberField("games", "総回転数（G）", 0, max, post.games)}
          ${postFields
            .map(([key, label, total, unit]) =>
              numberField(
                key,
                label + "（" + total + unit + "まで）",
                0,
                total,
                post[key],
              ),
            )
            .join("")}
          ${numberField("live", "ライブ獲得枚数（任意）", 0, max, post.live)}
          <label for="post-player">話し手</label>
          <select id="post-player"><option value="M">メル</option><option value="N">ナギ</option></select>
          <label for="post-mood">表情</label>
          <select id="post-mood">${moods
            .map((mood, i) => `<option value="${mood}">${faces[i]}</option>`)
            .join("")}</select>
        </div>
        <label for="post-line">ひと言（32文字まで）</label>
        <input id="post-line" maxlength="32" required>
        <label class="post-moon"><input type="checkbox" id="post-moon">月のマークを表示</label>
        <button type="submit" id="applyPost" class="primary">保存してプレビュー</button>
        <button type="button" id="resetPost">自動生成に戻す</button>
      </form>`,
    );
    if (!$("panel").open || !document.getElementById("postForm")) return;
    const input = (id: string) => element(HTMLInputElement, "#post-" + id);
    const player = element(HTMLSelectElement, "#post-player");
    const mood = element(HTMLSelectElement, "#post-mood");
    const line = input("line");
    player.value = post.line.player;
    mood.value = post.line.mood;
    line.value = post.line.text;
    input("moon").checked = post.moon;
    line.oninput = () =>
      line.setCustomValidity(
        line.value.trim() ? "" : "ひと言を入力してください。",
      );
    $("postForm").onsubmit = (event) => {
      event.preventDefault();
      if (!isExpression(mood.value)) return;
      const next = {
        net: input("net").valueAsNumber,
        games: input("games").valueAsNumber,
        skills: input("skills").valueAsNumber,
        prizes: input("prizes").valueAsNumber,
        achievements: input("achievements").valueAsNumber,
        live: input("live").value ? input("live").valueAsNumber : undefined,
        moon: input("moon").checked,
        line: {
          player: player.value,
          mood: mood.value,
          text: line.value.trim(),
        },
      };
      if (!validPost(next)) return;
      preferences.post = next;
      host.save();
      host.previewPost();
    };
    $("resetPost").onclick = () => {
      delete preferences.post;
      $("panel").close();
      host.save();
    };
  };
}
