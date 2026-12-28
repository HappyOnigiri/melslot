import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { tracker } from "../src/usage/tracker.ts";
import { japanDay, type PlayReport } from "../src/usage/model.ts";
import { receive, statement } from "../api/play.ts";
import { summarize } from "../tools/dashboard/stats.ts";
import { render } from "../tools/dashboard/view.ts";

function harness() {
  const store = new Map<string, string>();
  const reports: PlayReport[] = [];
  let time = Date.parse("2026-01-01T14:59:00Z");
  let online = false;
  const make = () =>
    tracker({
      storage: () => ({
        getItem: (k) => store.get(k) ?? null,
        setItem: (k, v) => store.set(k, v),
        removeItem: (k) => store.delete(k),
      }),
      now: () => time,
      uuid: () => crypto.randomUUID(),
      send: async (report) => {
        reports.push(report);
        return online;
      },
    });
  return {
    make,
    reports,
    tick: (ms: number) => {
      time += ms;
    },
    connect: () => {
      online = true;
    },
  };
}

await test("通信できなかった分を日付別に再送し、成功後も今日の累計から続ける", async () => {
  const { make, reports, tick, connect } = harness();
  const t = make();
  t.lever(false);
  tick(2000);
  t.finish(false, 120, 1);
  tick(800);
  t.lever(false);
  tick(1000);
  t.finish(false, 121, 2);
  assert.equal(reports.length, 1);
  tick(60000);
  t.lever(true);
  tick(250);
  t.finish(true, 122, 4);
  connect();
  const next = make();
  await next.flush();
  const result = reports.at(-1)!;
  const first = japanDay(Date.parse("2026-01-01T14:59:00Z"));
  assert.equal(result.player, reports[0].player);
  assert.equal(result.prior, 120);
  assert.deepEqual(result.days, [
    { day: first, manual: 2, manualMs: 3800, auto: 0, autoMs: 0, goals: 3 },
    { day: first + 1, manual: 0, manualMs: 0, auto: 1, autoMs: 250, goals: 4 },
  ]);
  await next.flush();
  assert.equal(reports.length, 3);
  next.finish(true, 123, 0);
  await next.flush();
  assert.deepEqual(reports.at(-1)!.days, [{ ...result.days[1], auto: 2 }]);
});

await test("非表示と放置を時間から除外し、送信中に進んだ分は未送信のまま残す", async () => {
  const { make, reports, tick, connect } = harness();
  tick(-3600000);
  const t = make();
  connect();
  t.lever(false);
  tick(500);
  t.finish(false, 0, 0);
  t.lever(false);
  tick(20);
  t.pause();
  tick(5000);
  t.finish(false, 1, 0);
  await Promise.resolve();
  tick(31000);
  t.lever(false);
  tick(2000);
  t.finish(false, 2, 0);
  t.lever(false);
  tick(31000);
  t.finish(false, 3, 0);
  await t.flush();
  assert.equal(reports.at(-1)!.days[0].manual, 4);
  assert.equal(reports.at(-1)!.days[0].manualMs, 2500);
  t.finish(false, 4, 0);
  const pending = t.flush();
  t.finish(false, 5, 0);
  await pending;
  await t.flush();
  assert.equal(reports.at(-1)!.days[0].manual, 6);
});

await test("オフで再送を破棄し、他のタブも送信を止める", async () => {
  const { make, reports } = harness();
  const t = make();
  const other = make();
  t.finish(false, 0, 0);
  assert.ok(t.setEnabled(false));
  assert.equal(make().enabled(), false);
  other.finish(true, 1, 0);
  await other.flush();
  assert.equal(reports.length, 1);
  t.setEnabled(true);
  t.finish(false, 2, 0);
  assert.notEqual(reports[1].player, reports[0].player);
  assert.equal(reports[1].days[0].manual, 1);
});

const site = "https://melslot.vercel.app";
const today = japanDay(Date.now());
const report = {
  player: crypto.randomUUID(),
  prior: 0,
  days: [
    { day: today, manual: 2, manualMs: 3400, auto: 0, autoMs: 0, goals: 2 },
  ],
};
function post(payload: unknown, origin = site) {
  return new Request(site + "/api/play", {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify(payload),
  });
}
await test("集計APIは本番の既定項目だけ受け付ける", async () => {
  const accepted: PlayReport[] = [];
  const save = async (r: PlayReport) => {
    accepted.push(r);
  };
  assert.equal(
    (await receive(new Request(site + "/api/play"), save)).status,
    405,
  );
  assert.equal(
    (await receive(post(report, "https://example.com"), save)).status,
    403,
  );
  for (const r of [
    null,
    {},
    { ...report, player: "invalid" },
    { ...report, save: {} },
    { ...report, days: [] },
    { ...report, days: [null] },
    { ...report, days: [...report.days, ...report.days] },
    ...[
      { day: today + 1 },
      { day: today - 90 },
      { manual: 0 },
      { auto: -1 },
      { autoMs: 100 },
      { manual: 2.5 },
      { goals: 256 },
      { extra: "x" },
    ].map((patch) => ({ ...report, days: [{ ...report.days[0], ...patch }] })),
  ])
    assert.equal((await receive(post(r), save)).status, 400);
  assert.equal((await receive(post("x".repeat(17000)), save)).status, 413);
  assert.equal((await receive(post(report), save)).status, 204);
  assert.deepEqual(accepted, [report]);
});
await test("SQLiteで古い累計と重複を無視し、到達状況は保持する", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync("tools/dashboard/schema.sql", "utf8"));
  const save = (r: PlayReport) => {
    const query = statement(r);
    assert.ok(typeof query === "object" && Array.isArray(query.args));
    const args = query.args.map((x) => {
      assert.ok(typeof x === "number" || typeof x === "string");
      return x;
    });
    return db.prepare(query.sql).run(...args).changes;
  };
  assert.equal(save(report), 1);
  assert.equal(save(report), 0);
  const d = report.days[0];
  assert.equal(
    save({
      ...report,
      days: [
        { ...d, day: today - 1 },
        { ...d, auto: 20, autoMs: 7000, goals: 1 },
      ],
    }),
    2,
  );
  assert.equal(save(report), 0);
  const rows = db.prepare("SELECT * FROM play_days ORDER BY day").all();
  assert.equal(rows.length, 2);
  assert.equal(rows[1].manual, 2);
  assert.equal(rows[1].auto, 20);
  assert.equal(rows[1].goals, 3);
  db.close();
});

await test("集計前のゲームを分離し、継続率には対象日が終わった新規のみを使う", () => {
  const row = (player: string, ago: number, manual: number, prior = 0) => ({
    player,
    prior,
    day: today - ago,
    manual,
    manualMs: 1000 * manual,
    auto: 0,
    autoMs: 0,
    goals: 1,
  });
  const s = summarize(
    [
      row("browser-a", 1, 100),
      row("browser-a", 2, 100),
      row("browser-b", 1, 10),
      row("browser-c", 12, 5, 1000),
      row("browser-c", 0, 50, 1000),
      row("browser-d", 31, 10),
      row("browser-d", 24, 10),
      row("browser-d", 1, 10),
    ],
    today,
    7,
  );
  assert.deepEqual(s.online, [1, 4, 4]);
  assert.equal(s.newPlayers, 2);
  assert.equal(s.daily.at(-1)!.returning, 1);
  assert.equal(s.medianGames, 30);
  assert.equal(s.period.games, 270);
  assert.equal(s.lifetime.games, 295);
  assert.equal(s.priorGames, 1000);
  assert.equal(s.milestones[1].hits, 1);
  assert.equal(s.goals[0].hits, 4);
  assert.deepEqual(s.retention, [
    { after: 1, base: 2, hits: 1 },
    { after: 7, base: 1, hits: 1 },
    { after: 30, base: 1, hits: 1 },
  ]);
  assert.doesNotMatch(
    render(s, "people", Date.now()),
    /browser-a|NaN|Infinity/,
  );
  const empty = render(summarize([], today, 30), "time", Date.now());
  assert.match(empty, /遊技記録はまだありません/);
  assert.doesNotMatch(empty, /NaN|Infinity/);
});
