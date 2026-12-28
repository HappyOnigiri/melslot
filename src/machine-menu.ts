import {
  backgroundMenu,
  bindBackground,
  installBackground,
} from "./cabinet-background.ts";
import { usageNotice } from "./usage/browser.ts";
import { ticket } from "./share/view.ts";
import { rateOf } from "./casino/rules.ts";
import { $, element } from "./dom.ts";
import { chime, levels, unlock, pad, syncSound } from "./audio.ts";
import { credits } from "./credits.ts";
import { drawing, restoreQuality, type Quality } from "./picture-quality.ts";
import { repaintTitle } from "./titles/player.ts";
import { displayMenu, bindDisplayMenu } from "./display-controls.ts";
import { playGuide } from "./play-guide.ts";
import { payoutGuide, bindPayoutGuide } from "./payout-guide.ts";
import type { Action, Dialog } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { symbolSource, symbolNames } from "./symbols.ts";
import { strips, position } from "./engine/reels.ts";
type SoundSetting = {
  enabled: boolean;
  set: (enabled: boolean) => void;
};

const audioKeys = ["music", "fx"] as const;
const soundNames = { music: "BGM", fx: "効果音" };
const qualities: Record<Quality, string> = {
  auto: "自動調整",
  high: "高画質モード",
  light: "軽量モード",
};

function settingsOptions() {
  return (
    '<button type="button" id="data"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20v-6m7 6V5m7 15V9" /></svg>遊技データ</button>' +
    '<h3 id="controlTitle">操作・演出</h3>' +
    '<p class="hint">ボーナス終了とライブ終演は、1回目のタップで結果を表示し、次のタップで回転します。PCではBキーでMAX BET、スペースキーで回転・停止できます。</p>' +
    displayMenu() +
    backgroundMenu() +
    '<label class="switch">演出の画質<select id="quality">' +
    Object.entries(qualities)
      .map(([value, name]) => `<option value="${value}">${name}</option>`)
      .join("") +
    "</select></label>" +
    (typeof navigator.vibrate === "function"
      ? '<label class="switch">タップ時に振動<input id="vibrate" type="checkbox"></label>'
      : "") +
    '<h3 id="volumeTitle">音量</h3>' +
    '<label class="switch">サウンド<input id="sound" type="checkbox"></label>' +
    audioKeys
      .map(
        (key) =>
          '<label class="volume">' +
          soundNames[key] +
          '<input type="range" id="' +
          key +
          '" min="0" max="100" value="' +
          levels[key] +
          '"><output>' +
          levels[key] +
          "</output></label>",
      )
      .join("") +
    usageNotice() +
    '<p class="version">バージョン ' +
    SLOT_VERSION +
    "</p>"
  );
}

function bindSettings(s: GameState, save: Action, sound: SoundSetting) {
  bindDisplayMenu();
  bindBackground();
  const vibrate = document.querySelector<HTMLInputElement>("#vibrate");
  if (vibrate) {
    vibrate.checked = s.vibrate;
    vibrate.onchange = () => {
      s.vibrate = vibrate.checked;
      save();
    };
  }
  const quality = element(HTMLSelectElement, "#quality");
  quality.value = drawing.quality;
  quality.onchange = () => {
    drawing.quality = restoreQuality(quality.value);
    repaintTitle();
    save();
  };
  const toggle = $("sound");
  toggle.checked = sound.enabled;
  toggle.onchange = () => {
    sound.enabled = toggle.checked;
    sound.set(toggle.checked);
  };
  for (const key of audioKeys) {
    const input = $(key);
    input.oninput = () => {
      levels[key] = input.valueAsNumber;
      if (input.nextElementSibling instanceof HTMLOutputElement)
        input.nextElementSibling.value = String(levels[key]);
      unlock(sound.enabled, s);
      save();
    };
    $(key).onchange = () => {
      if (key === "fx") pad(1);
    };
  }
}

export function installMachineMenu(host: {
  data: Action;
  share: Action;
  state: () => GameState;
  dialog: Dialog;
  save: Action;
  sync: () => boolean;
  sound: () => boolean;
  setSound: (enabled: boolean) => void;
}) {
  installBackground();
  $("menu").onclick = () => {
    const s = host.state();
    showMachineMenu(
      s,
      host.data,
      host.share,
      host.dialog,
      host.save,
      host.sync,
      {
        enabled: host.sound(),
        set(enabled) {
          if (enabled) {
            unlock(true, s);
            chime("on");
          } else syncSound(false, s);
          host.setSound(enabled);
        },
      },
    );
  };
}

function showMachineMenu(
  s: GameState,
  data: Action,
  share: Action,
  dialog: Dialog,
  save: Action,
  sync: () => boolean,
  sound: SoundSetting,
) {
  const tabs = [
    {
      id: "settingsTab",
      label: "設定",
      render: () => ticket(s) + settingsOptions(),
      bind: () => {
        $("shareTicket").onclick = share;
        $("data").onclick = data;
        bindSettings(s, save, sound);
      },
    },
    { id: "howtoTab", label: "遊び方", render: playGuide },
    {
      id: "payoutTable",
      label: "配当",
      render: () => payoutGuide(rateOf(s), reelLayout(s)),
      bind: bindPayoutGuide,
    },
    { id: "creditsTab", label: "クレジット", render: credits },
  ];
  dialog(
    "遊び方・設定",
    '<div class="menu-tabs" role="tablist" aria-label="遊び方・設定">' +
      tabs
        .map(
          ({ id, label }) =>
            '<button type="button" role="tab" aria-selected="false" tabindex="-1" id="' +
            id +
            '" aria-controls="' +
            id +
            'Panel">' +
            label +
            "</button>",
        )
        .join("") +
      "</div>" +
      tabs
        .map(
          ({ id }) =>
            '<section role="tabpanel" class="menu-tab-panel" tabindex="0" id="' +
            id +
            'Panel" aria-labelledby="' +
            id +
            '" hidden></section>',
        )
        .join(""),
  );
  // The dialog may decline to open during a reel reveal.
  if (!$("panel").matches("[open][data-page]")) return;

  const buttons = tabs.map(({ id }) => element(HTMLButtonElement, "#" + id));
  const panels = tabs.map(({ id }) => $(id + "Panel"));
  // The settings controls still refer to the state that opened this menu.
  for (const type of ["input", "change"]) {
    panels[0].addEventListener(
      type,
      (event) => {
        if (sync()) event.stopImmediatePropagation();
      },
      true,
    );
  }
  function select(index: number) {
    for (const [i, button] of buttons.entries()) {
      const selected = i === index;
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
      panels[i].hidden = !selected;
    }
    const panel = panels[index];
    if (!panel.hasChildNodes()) {
      panel.innerHTML = tabs[index].render();
      tabs[index].bind?.();
    }
  }

  for (const [i, button] of buttons.entries()) {
    button.onclick = () => {
      select(i);
      button.focus({ preventScroll: true });
    };
    button.onkeydown = (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const next = new Map([
        ["ArrowLeft", (i + tabs.length - 1) % tabs.length],
        ["ArrowRight", (i + 1) % tabs.length],
        ["Home", 0],
        ["End", tabs.length - 1],
      ]).get(event.key);
      if (next === undefined) return;
      event.preventDefault();
      select(next);
      buttons[next].focus();
    };
  }
  select(0);
}

function reelLayout(s: GameState) {
  const names = symbolNames;
  const center = strips.map((_, i) =>
    s.spin && !s.spin.stopped.includes(i) ? null : position(s, i),
  );
  const cells = strips[0]
    .map(
      (_, k) =>
        '<tr><th scope="row">' +
        String(strips[0].length - k).padStart(2, "0") +
        "</th>" +
        strips
          .map((row, i) => {
            const symbol = row[k];
            const active = center[i] === k;
            return (
              "<td" +
              (active ? ' class="centerCell"' : "") +
              '><img alt="' +
              names[symbol] +
              (active ? "（停止中段）" : "") +
              '" src="' +
              symbolSource(symbol) +
              '"></td>'
            );
          })
          .join("") +
        "</tr>",
    )
    .join("");
  return (
    "<h3>リール配列</h3>" +
    '<p class="hint">各20コマ。金枠は停止中の中段です。図柄は上から下へ流れ、20番の次は01番です。</p>' +
    '<div class="strip-layout"><table><thead><tr><th>NO.</th><th>左</th><th>中</th><th>右</th></tr></thead><tbody>' +
    cells +
    "</tbody></table></div>" +
    '<p class="hint">目押し中も回転速度は変わりません。チェリーと中段チェリーは、左リールの上段〜枠外（上側）にBARを狙います。中段チェリーは外しても右上がりのリプレイ揃いで15枚です。</p>' +
    '<p class="hint">スイカは左上・中段を狙います。右は12番の赤7がスイカの代用になるため目押し不要です。逆回転中のセッション柄と7は自動で揃います。</p>'
  );
}
