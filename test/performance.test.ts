import assert from "node:assert/strict";
import { test } from "node:test";
import { buttonAction, panelInput } from "../src/controls.ts";
import { startDebug, stopDebug } from "../src/debug/draw.ts";
import { decideJudge, openJudge } from "../src/engine/live-judge.ts";
import { nextReel } from "../src/stop-order.ts";
import { play } from "../tools/performance/page.ts";
import { dice } from "./support.ts";
import { offerShrine } from "../src/engine/shrine.ts";
import { unlockMedals, unlockShop } from "../src/prizes/collection.ts";
import { restoreGameState } from "../src/save-state.ts";
import {
  judge,
  labels,
  layersByPress,
  pictureEffort,
  rateOf,
} from "../tools/performance/analyze.ts";
import { calibrate, phone, phoneTime } from "../tools/performance/device.ts";
import { assembly } from "../tools/performance/layers.ts";
import { scenes } from "../tools/performance/scenes.ts";
import { restoreLines } from "../tools/performance/source-lines.ts";
import {
  causes,
  inputs,
  parts,
  perFrame,
  samples,
  timingEvent,
  type TraceEvent,
  work,
} from "../tools/performance/trace.ts";

const event = (name: string, ts: number, dur?: number, args = {}) =>
  ({
    name,
    ph: dur === undefined ? "I" : "X",
    pid: 1,
    tid: 1,
    ts,
    dur,
    args,
  }) satisfies TraceEvent;

await test("すべての場面の保存データを作れ、ID が重ならない", () => {
  assert.equal(new Set(scenes.map(({ id }) => id)).size, scenes.length);
  for (const { id, seed } of scenes) assert(seed().s.coins > 0, id);
});

await test("計測用のセーブを復元しても景品交換所の初回案内が出ない", () => {
  for (const { id, seed } of scenes) {
    const s = restoreGameState(JSON.parse(JSON.stringify(seed().s)));
    offerShrine(s);
    unlockShop(s);
    assert.equal(s.prizes?.tutorial, undefined, id);
  }
});

await test("景品交換所は計測中の第3停止で初めて開く", () => {
  const { s, debug } = scenes.find(({ id }) => id === "prizes")!.seed();
  const state = restoreGameState(s);
  assert(startDebug(state, debug, () => 0.93));
  for (const reel of [0, 1, 2]) {
    assert.equal(unlockShop(state), false);
    assert(stopDebug(state, debug, reel));
  }
  assert.equal(state.coins, unlockMedals);
  assert(unlockShop(state));
  assert.equal(state.prizes?.tutorial, "welcome");
});

await test("長い記録を絞っても、操作と描画、CPUの内訳を読む印が残る", () => {
  const marks = [
    "input:stop",
    "thread_name",
    "Profile",
    "ProfileChunk",
    "BeginMainThreadFrame",
    "DrawFrame",
    "Display::DrawAndSwap",
    "Animation",
  ].map((name) => event(name, 0));
  const kept = [...marks, event("RunTask", 0, 500), event("Layout", 50, 80)];
  assert.deepEqual([...kept, event("flow", 100)].filter(timingEvent), kept);
});

await test("入力の印を付けた処理は、前の操作でなく今の操作の区間に入る", () => {
  const mark = (action: string, at: number) => ({
    ...event("input:" + action, at, undefined, {
      data: { startTime: at / 1000 },
    }),
    cat: "blink.user_timing",
  });
  const jobs = work([event("RunTask", 0, 100), event("RunTask", 500, 500)]);
  assert.deepEqual(
    inputs([mark("start", 50), mark("stop", 550), mark("end", 2000)], jobs),
    [
      { action: "start", from: 0, to: 500, at: 0.05 },
      { action: "stop", from: 500, to: 2000, at: 0.55 },
    ],
  );
});

await test("CPU は点数が目標に近づくまで減速の倍率を測り直す", async () => {
  // The score falls a little slower than the slowdown.
  const { own, reached, rate } = await calibrate((slowdown) =>
    Promise.resolve(4000 / slowdown ** 0.9),
  );
  assert.equal(own, 4000);
  assert(Math.abs(reached / phone.cpuScore - 1) < 0.04);
  assert(rate > 4 && rate < 5);
});

await test("処理の時間を最も内側の種類へ分け、CPU を使った時間だけを数える", () => {
  const events: TraceEvent[] = [
    { ...event("RunTask", 0, 100_000), tdur: 60_000 },
    { ...event("FunctionCall", 10_000, 60_000), tdur: 30_000 },
    // The machine gave its time to others in the middle of this layout.
    { ...event("Layout", 20_000, 30_000), tdur: 5_000 },
    event("RunTask", 200_000, 10_000),
  ];
  assert.deepEqual(
    parts(events).map(({ kind, own }) => [kind, own]),
    [
      ["ブラウザの内部処理", 30_000],
      ["JavaScript", 25_000],
      ["レイアウト", 5_000],
      ["ブラウザの内部処理", 10_000],
    ],
  );
  assert.deepEqual(work(events), [
    { from: 0, to: 100_000, ms: 60 },
    { from: 200_000, to: 210_000, ms: 10 },
  ]);
});

await test("GPU の応答待ちは、CPU を使わなくても止まった時間として数える", () => {
  const events: TraceEvent[] = [
    { ...event("FunctionCall", 0, 50_000), tdur: 10_000 },
    { ...event("ImplementationBase::WaitForCmd", 5_000, 40_000), tdur: 1_000 },
    { ...event("CommandBufferHelper::Finish", 6_000, 38_000), tdur: 900 },
  ];
  assert.equal(work(events)[0].ms, 49);
  assert.deepEqual(causes(parts(events), [], { from: 0, to: 50_000 }), [
    ["GPU の応答待ち", 40],
    ["JavaScript", 9],
  ]);
});

await test("処理の原因に、実行していたゲームの関数名を付ける", () => {
  const events: TraceEvent[] = [
    event("thread_name", 0, undefined, { name: "CrRendererMain" }),
    event("Profile", 0, undefined, { data: { startTime: 0 } }),
    event("ProfileChunk", 0, undefined, {
      data: {
        cpuProfile: {
          nodes: [
            { id: 1, callFrame: { functionName: "(root)" } },
            {
              id: 2,
              parent: 1,
              callFrame: {
                functionName: "fit",
                url: "http://127.0.0.1/src/view.ts?t=1",
                lineNumber: 11,
              },
            },
            {
              id: 3,
              parent: 2,
              callFrame: { functionName: "getBoundingClientRect" },
            },
          ],
          samples: [1, 2, 3, 3],
        },
        timeDeltas: [500, 1000, 2000, 1000],
      },
    }),
  ];
  const profile = samples(events, 1);
  assert.deepEqual(
    profile.map(({ at }) => at),
    [500, 1500, 3500, 4500],
  );
  const source = "fit (src/view.ts:12)";
  assert.deepEqual(
    causes(
      parts([event("FunctionCall", 1000, 5000), event("Layout", 3000, 3000)]),
      profile,
      { from: 1000, to: 6000 },
    ),
    [
      ["レイアウト ← " + source, 3],
      [source, 2],
    ],
  );
});

await test("関数の行を、型を除く前のコードの行に戻す", async () => {
  const frame = (url: string) => ({ url, lineNumber: 0, columnNumber: 0 });
  const nodes = ["/src/view.ts?t=1", "/a.js"].map((path) => ({
    callFrame: frame("http://127.0.0.1" + path),
  }));
  const chunk = event("ProfileChunk", 0, undefined, {
    data: { cpuProfile: { nodes } },
  });
  await restoreLines([chunk], (path) =>
    Promise.resolve(
      // The first line of the output came from the fifth line.
      JSON.stringify({
        version: 3,
        sources: [path],
        names: [],
        mappings: "AAIA",
      }),
    ),
  );
  assert.deepEqual(
    nodes.map(({ callFrame }) => callFrame.lineNumber),
    [4, 0],
  );
});

await test("処理の時間を、コマの始まりごとに足す", () => {
  const task = (from: number, ms: number) => ({ from, to: from, ms });
  const tasks = [
    task(0, 9),
    task(10, 1),
    task(15, 2),
    task(40, 4),
    task(99, 8),
  ];
  assert.deepEqual(
    perFrame(tasks, [5, 10, 20, 30, 95], { from: 10, to: 90 }),
    [3, 0, 4],
  );
  assert.deepEqual(perFrame(tasks, [], { from: 0, to: 90 }), []);
});

await test("合成の塗りは、途中の描画先と効果の分も画面の枚数で数える", () => {
  const quad = (width: number, height: number, more = {}) => ({
    visible_rect_as_target_space_quad: [
      0,
      0,
      width,
      0,
      width,
      height,
      0,
      height,
    ],
    ...more,
  });
  const found = assembly({
    device_viewport_size: { width: 100, height: 200 },
    frame: {
      render_passes: [
        {
          output_rect: [0, 0, 100, 100],
          quad_list: [quad(100, 100)],
          shared_quad_state_list: [{ blend_mode: "DstIn" }],
        },
        {
          output_rect: [0, 0, 100, 200],
          quad_list: [quad(100, 200), quad(100, 100, { filters: [{}] })],
        },
      ],
    },
  });
  assert.deepEqual(found, {
    screens: 2.5,
    passes: 2,
    extra: [["mask 100×100", 0.5]],
  });
  assert.equal(assembly({}), undefined);
});

await test("区間の名前はゲーム数と停止順で付ける", () => {
  assert.deepEqual(
    labels(
      ["load", "bet", "start", "stop", "stop", "settled", "judge"].map(
        (action) => ({
          action,
        }),
      ),
    ),
    [
      "読み込み後",
      "BET後",
      "1G目 レバー後",
      "1G目 第1停止後",
      "1G目 第2停止後",
      "1G目 レバー（合計表示）後",
      "2G目 レバー（LIVE JUDGE）後",
    ],
  );
});

await test("止まる・コマ落ち・余裕がない・滑らかを数値で分ける", () => {
  const calm = { typical: 5, high: 8 };
  const costs = {
    main: calm,
    compositor: calm,
    display: calm,
    process: calm,
    chip: calm,
  };
  const verdict = (longest: number, more = {}) =>
    judge({ longest, costs: { ...costs, ...more } }).verdict;
  assert.equal(verdict(10), "smooth");
  assert.equal(verdict(40), "tight");
  assert.equal(verdict(10, { chip: { typical: 10, high: 20 } }), "tight");
  assert.equal(verdict(60), "drop");
  assert.equal(verdict(10, { display: { typical: 20, high: 30 } }), "drop");
  // The driver of the runner says nothing about the phone.
  assert.equal(verdict(10, { process: { typical: 20, high: 30 } }), "smooth");
  assert.equal(verdict(150), "stop");
  const slow = { ...costs, chip: { typical: 25, high: 30 } };
  assert.equal(rateOf(slow), 40);
  assert.equal(Math.round(rateOf(costs)), 60);
});

/** A picture whose pixels take that many times as long as the reference. */
const tries = (share: number) => ({
  whole: Array<number>(6).fill(share * 1000 + 50),
  bare: Array<number>(6).fill(50),
  reference: Array<number>(6).fill(1000),
});

await test("GPU の時間は中央の回で測り、混雑した回や時計が止まった回に左右されない", () => {
  const load = 1e8;
  const right = 2 * load;
  const { whole, bare, reference } = tries(2);
  assert.equal(
    pictureEffort({ tries: { whole, bare, reference }, load }),
    right,
  );
  // Others on the same chip slow some tries down.
  const busy = [9000, 4000, ...whole.slice(2)];
  assert.equal(
    pictureEffort({ tries: { whole: busy, bare, reference }, load }),
    right,
  );
  // The clock of a virtual chip sometimes stands still.
  for (const broken of [0, 1]) {
    const spoil = (all: number[]) => [broken, ...all.slice(1)];
    assert.equal(
      pictureEffort({
        tries: {
          whole: spoil(whole),
          bare: spoil(bare),
          reference: spoil(reference),
        },
        load,
      }),
      right,
    );
  }
  const none = Array<number>(6).fill(0);
  assert.equal(
    pictureEffort({ tries: { whole, bare: none, reference }, load }),
    2.05 * load,
  );
  assert.equal(
    pictureEffort({ tries: { whole, bare, reference: none }, load }),
    undefined,
  );
});

await test("合成の塗りと GPU の描画を、その前に押した操作の区間へ分ける", () => {
  const frame = (at: number, screens: number) => ({
    at,
    screens,
    passes: 1,
    extra: [],
  });
  const presses = ["start", "stop", "end"].map((action, i) => ({
    action,
    at: i * 100,
  }));
  const drawing = (at: number, share: number, place = "skyView") => ({
    at,
    tries: tries(share),
    load: 1e8,
    place,
    width: 885,
    height: 498,
    drawn: 885 * 498,
  });
  const found = layersByPress({
    presses,
    frames: [frame(10, 2), frame(50, 4), frame(60, 3), frame(250, 9)],
    drawings: [
      [],
      [drawing(20, 2), drawing(21, 6, "title")],
      [drawing(70, 2), drawing(71, 6, "title")],
      // One canvas without a time leaves the whole moment out.
      [drawing(72, 2), { ...drawing(73, 6, "title"), tries: tries(NaN) }],
      [drawing(150, 2)],
    ],
  });
  const drawn = (typical: number, high: number, name: string, ms: number) => ({
    typical,
    high,
    canvas: { name: name + " 885×498", ms },
  });
  const [small, large] = [phoneTime(2e8), phoneTime(6e8)];
  // Canvases of the same moment add up. Moments without any do not count.
  assert.deepEqual(found, [
    {
      action: "start",
      screens: { typical: 3, most: 4, extra: [] },
      drawn: drawn(small + large, small + large, "title", large),
    },
    { action: "stop", drawn: drawn(small, small, "skyView", small) },
  ]);
});

async function playPanel(
  id: string,
  options: {
    blocked?: boolean;
    heldUntil?: number;
    dialog?: boolean;
    change?: boolean;
    settle?: boolean;
    levers?: number;
  } = {},
) {
  const scene = scenes.find((item) => item.id === id)!;
  const { s, debug } = scene.seed();
  const { levers = scene.levers, dialog, change, blocked } = options;
  const initialGames = s.games;
  const rng = dice(7);
  let settle = options.settle;
  let now = 0;
  const clicks: string[] = [];
  const action = () => buttonAction(s, { movie: false });
  class Button {
    disabled = false;
    dataset: Record<string, string> = { action: action() };
    click() {
      const command = action();
      clicks.push(command);
      const accepted = panelInput(s, command, (): "settled" | void => {
        if (blocked || (command === "stop" && now < (options.heldUntil ?? 0)))
          return;
        if (settle && s.legend?.climb?.revived && command === "start") {
          settle = false;
          return "settled";
        }
        if (command === "open") openJudge(s);
        else if (command === "judge") decideJudge(s, () => 0.93, "double");
        else if (command === "stop") stopDebug(s, debug, nextReel(s.spin!)!);
        else startDebug(s, debug, rng);
        this.dataset.action = action();
      });
      if (accepted) this.dataset.accepted = accepted;
    }
  }
  const panel = new Button();
  const globals = {
    HTMLButtonElement: Button,
    document: {
      getElementById: () => panel,
      querySelector: (selector: string) =>
        (
          selector.startsWith(".stops")
            ? now < (options.heldUntil ?? 0)
            : dialog
        )
          ? {}
          : null,
    },
    performance: { now: () => now, mark: () => {} },
    setTimeout: (done: () => void, ms: number) => {
      now += ms;
      if (change && s.games > initialGames && ms === 2400)
        panel.dataset.action = "judge";
      done();
    },
  };
  const previous = Object.entries(globals).map(([name, value]) => {
    const prior = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    return () => {
      if (prior) Object.defineProperty(globalThis, name, prior);
      else Reflect.deleteProperty(globalThis, name);
    };
  });
  try {
    const result = await play({
      levers,
      look: 1100,
      buttons: scene.buttons,
      limit: 160000,
    });
    return {
      ...result,
      clicks,
      games: s.games - initialGames,
      revived: s.legend?.climb?.revived,
    };
  } finally {
    previous.forEach((restore) => restore());
  }
}

await test("計測は無反応のレバーや案内中の操作を完了にしない", async () => {
  for (const options of [{ blocked: true }, { dialog: true }]) {
    const result = await playPanel("daily", options);
    assert.equal(result.finished, false);
    assert.equal(result.pulled, 0);
    assert.equal(result.games, 0);
    assert.equal(result.clicks.length, options.blocked ? 1 : 0);
  }
  const changed = await playPanel("daily", { change: true });
  assert.equal(changed.finished, false);
  assert.equal(changed.pulled, 1);
  assert.equal(changed.games, 1);
  assert.equal(changed.clicks.length, 4);
  const missing = await playPanel("shrine");
  assert.equal(missing.pulled, 1);
  assert.equal(missing.finished, false);
});

await test("RUSH突入の見出しがリールを覆う間は停止を押さず、解除後に3回止める", async () => {
  const result = await playPanel("rush", { heldUntil: 5000, levers: 1 });
  assert.equal(result.finished, true);
  assert.deepEqual(result.clicks, ["start", "stop", "stop", "stop"]);
  const locked = await playPanel("rush", { heldUntil: Infinity, levers: 1 });
  assert.equal(locked.finished, false);
  assert.deepEqual(locked.clicks, ["start"]);
});

await test("計測は回転と判定だけを数え、演出の終了や停止を除く", async () => {
  const daily = await playPanel("daily");
  assert.equal(daily.finished, true);
  assert.equal(daily.pulled, 5);
  assert.equal(daily.games, 5);
  const liveJudge = await playPanel("judge", { levers: 3 });
  assert.equal(liveJudge.finished, true);
  assert.equal(liveJudge.pulled, 3);
  assert.equal(liveJudge.games, 2);
  assert.deepEqual(liveJudge.clicks.slice(-2), ["open", "judge"]);
  const drive = await playPanel("drive-back", { settle: true });
  assert.equal(drive.finished, true);
  assert.equal(drive.pulled, 3);
  assert.equal(drive.games, 2);
  assert.equal(drive.revived, true);
  assert.deepEqual(
    drive.clicks.filter((action) => action !== "stop"),
    ["judge", "start", "start", "start"],
  );
});
