import { $, element, type Action, type DataDialog } from "../dom.ts";
import type { GameState } from "../engine/types.ts";
import { finished } from "../casino/rules.ts";
import { faceIcon } from "../portrait-art.ts";
import { latest } from "../engine/results.ts";
import { installPhoto } from "./photo.ts";
import { card } from "./card.ts";
import { greeting } from "./milestones.ts";
import {
  playNet,
  score,
  signed,
  icons,
  formatPost,
  type Post,
  type Score,
} from "./score.ts";

const x = `<svg viewBox="0 0 24 24" aria-hidden="true">
<path fill-rule="evenodd" d="M2.02 2H8.6l5.15 6.89L19.72 2h2.16l-7.15 8.22L23.35 22h-6.61l-5.62-7.55L4.55 22H2.38l7.75-8.9L2.02 2Z
m3.21 1.59L17.55 20.4h2.58L7.8 3.59Z"/></svg>`;

const slotIcon = `<svg viewBox="0 0 24 24" aria-hidden="true">
 <path d="M19 15h3V6" fill="none" stroke="#555572" stroke-width="2"/>
 <circle cx="22" cy="5" r="2" fill="#ee3457"/>
 <rect x="1" y="3" width="18" height="19" rx="3" fill="#be2345"/>
 <rect x="1" y="3" width="18" height="16" rx="3" fill="#ff5a50"/>
 <path fill="#fff" d="M2 7h16v9H2z"/>
 <path stroke="#b72b4d" stroke-width="1.65" fill="none" d="M3 9h3l-2 6M8 9h3l-2 6M13 9h3l-2 6"/>
 <path stroke="#ffdd59" stroke-width="2" d="M5 5h10"/>
 </svg>`.replaceAll(/\s+</g, "<");

export function ticket(s: GameState) {
  const amount = signed(playNet(s)) + "枚";
  return `<button type="button" id="shareTicket" aria-label="累計収支 ${amount} 結果をXに投稿">
 <span><small>${amount.length > 10 ? "" : "累計収支　"}${amount}</small>結果を投稿</span><i>${x}</i></button>`;
}

// Encode off the input handler while keeping a self-contained download URL.
function png(canvas: HTMLCanvasElement) {
  return new Promise<string>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) return reject(Error("PNG"));
      const reader = new FileReader();
      reader.onload = () =>
        typeof reader.result === "string"
          ? resolve(reader.result)
          : reject(Error("PNG"));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    }, "image/png");
  });
}

function preview(result: Score, dialog: DataDialog, settings: boolean) {
  dialog(
    "投稿プレビュー",
    `<div id="sharePreview">
 <div id="shareText" tabindex="0"></div>
 <img id="shareImage" alt="遊技成績の投稿用画像" hidden>
 <p id="shareHint" role="status">画像を作成中…</p>
 <div><button type="button" id="shareCopy">本文をコピー</button>
 <a id="shareSave" download="melslot-${result.games}G.png" hidden>画像を保存</a></div>
 <a id="shareX" href="https://x.com/intent/tweet?text=${encodeURIComponent(result.text)}"
 target="_blank" rel="noopener noreferrer">${x}で投稿</a>
 <p>本文を入れた状態でXを開きます。自動投稿はしません。</p>
 <button type="button" id="shareClose">ゲーム画面に戻る</button></div>`,
    settings
      ? {
          id: "shareBack",
          label: "設定に戻る",
          action: () => {
            $("menu").click();
            $("shareTicket").focus();
          },
        }
      : undefined,
  );
  if (!$("panel").open || !document.getElementById("sharePreview")) return;
  const text = $("shareText"),
    hint = $("shareHint");
  const index = result.text.indexOf(icons[1]);
  if (index < 0) text.textContent = result.text;
  else {
    text.append(result.text.slice(0, index));
    text.insertAdjacentHTML(
      "beforeend",
      "<span>" + icons[1] + "</span>" + slotIcon,
    );
    text.append(result.text.slice(index + icons[1].length));
  }
  $("shareClose").onclick = () => $("panel").close();
  const copy = $("shareCopy");
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(result.text);
      copy.textContent = "コピーしました";
    } catch {
      const range = document.createRange();
      range.selectNodeContents(text);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      copy.textContent = "本文を選択してコピー";
    }
  };
  const image = element(HTMLImageElement, "#shareImage"),
    link = element(HTMLAnchorElement, "#shareSave");
  void card(result)
    .then(async (canvas) => {
      if (!image.isConnected) return;
      const url = await png(canvas);
      if (!image.isConnected) return;
      image.src = url;
      link.href = url;
      image.hidden = link.hidden = false;
      hint.textContent = "画像は保存してからXで添付できます。";
    })
    .catch(() => {
      hint.textContent = "画像を作成できませんでした。本文だけで投稿できます。";
    });
}

export function installShare(
  state: () => GameState,
  dialog: DataDialog,
  sync: () => boolean,
  save: Action,
  post: () => Post | undefined,
) {
  const prompt = $("sharePrompt");
  const recap = $("recap");
  function current(s: GameState, live = false) {
    const custom = post();
    if (custom) return formatPost(custom);
    const home = s.casino?.normal ?? s;
    const band = home.shareVoice?.band;
    const result = score(s, live ? (latest(s) ?? undefined) : undefined);
    if (home.shareVoice?.band !== band) save();
    return result;
  }
  function open(source: "settings" | "photo" | "prompt") {
    if (sync()) return;
    const result = current(state(), source === "photo");
    preview(result, dialog, source === "settings");
  }
  const photo = installPhoto(recap, x, () => open("photo"));
  prompt.onclick = () => open("prompt");
  let visible: GameState | undefined;
  let at = 0;
  function paint(blocked: boolean) {
    const s = state(),
      home = s.casino?.normal ?? s;
    if (
      visible &&
      (visible !== s || s.spin || at !== s.games || !recap.hidden)
    ) {
      visible = undefined;
      prompt.hidden = true;
    }
    if (!recap.hidden) {
      photo.show(current(s, true));
      return;
    }
    photo.clear();
    if (
      !home.pendingShare ||
      blocked ||
      s.spin ||
      document.hidden ||
      $("panel").open ||
      $("cabinet").inert ||
      finished(s) ||
      (s.casino?.inside !== undefined && !s.casino.normal) ||
      s.mode !== "normal" ||
      s.scene ||
      s.verdict ||
      s.cue ||
      s.parody ||
      s.pledge ||
      s.judge ||
      s.resultNotice ||
      s.bonusResult ||
      element(".lyric").textContent ||
      $("aside").textContent ||
      $("event").textContent ||
      !$("leftFirst").hidden ||
      !$("bonusOrder").hidden
    )
      return;
    const { mood, text } = greeting(home.pendingShare);
    prompt.innerHTML = `<b>${text}</b><span>${x}投稿</span>`;
    const { frame } = faceIcon("M", mood);
    frame.setAttribute("aria-hidden", "true");
    prompt.prepend(frame);
    prompt.hidden = false;
    const line = element("b", prompt);
    if (line.scrollWidth > line.clientWidth)
      line.style.fontSize =
        (4.55 * line.clientWidth) / line.scrollWidth + "cqw";
    visible = s;
    at = s.games;
    delete home.pendingShare;
    save();
  }
  return {
    paint,
    fromSettings: () => open("settings"),
    fromDebug: () => open("prompt"),
  };
}
