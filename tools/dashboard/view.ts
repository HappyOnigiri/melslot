import { readFileSync } from "node:fs";
import type { Stats } from "./stats.ts";

const css = readFileSync(new URL("./style.css", import.meta.url), "utf8");
const icon =
  "data:image/png;base64," +
  readFileSync(new URL("../../public/icon-180.png", import.meta.url)).toString(
    "base64",
  );
const n = (x: number) =>
  x.toLocaleString("ja-JP", { maximumFractionDigits: 1 });
const pct = (hits: number, base: number) =>
  base ? n((hits / base) * 100) + "%" : "—";
const date = (day: number) => {
  const d = new Date(day * 86400000);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
};
function duration(ms: number) {
  const sec = Math.round(ms / 1000);
  if (ms > 0 && !sec) return "1秒未満";
  if (sec < 60) return sec + "秒";
  if (sec < 3600) return Math.floor(sec / 60) + "分" + (sec % 60) + "秒";
  return (
    n(Math.floor(sec / 3600)) + "時間" + (Math.floor(sec / 60) % 60) + "分"
  );
}
function progress(label: string, hits: number, base: number) {
  return `<div class="progress"><span>${label}</span>
    <div class="track"><i style="width:${base ? (100 * hits) / base : 0}%"></i></div>
    <b>${n(hits)}人</b><span>${pct(hits, base)}</span></div>`;
}
const metrics = { people: "人数", games: "ゲーム数", time: "遊技時間" };
type Metric = keyof typeof metrics;
function chart(s: Stats, metric: Metric) {
  const people = metric === "people";
  const values = s.daily.map((d) => {
    if (people) return [d.newPlayers, d.returning];
    return metric === "games" ? [d.manual, d.auto] : [d.manualMs, d.autoMs];
  });
  const peak = Math.max(...values.map(([a, b]) => a + b));
  const scale = metric === "time" ? 1000 : 1;
  const step = Math.max(1, Math.ceil(peak / (4 * scale))) * scale;
  const fmt = (v: number) =>
    metric === "time" ? duration(v) : n(v) + (people ? "人" : "G");
  const [left, right] = people ? ["新規", "再訪・既存"] : ["手動", "オート"];
  const labelEvery = s.range === 7 ? 1 : s.range === 30 ? 5 : 15;
  return `<div class="legend"><span>${left}</span><span>${right}</span></div>
  <div class="chart">
    <div class="axis">${[4, 3, 2, 1, 0].map((i) => `<span>${fmt(step * i)}</span>`).join("")}</div>
    <div class="plot">
      ${values
        .map(([a, b], i) => {
          const day = date(s.daily[i].day);
          const title = `${day}　${left} ${fmt(a)}　${right} ${fmt(b)}`;
          return `<div class="bar" title="${title}" aria-label="${title}">
          <i style="height:${(a * 25) / step}%"></i><i style="height:${(b * 25) / step}%"></i>
          ${(i + 1) % labelEvery === 0 || (!i && s.range === 7) ? `<span>${day}</span>` : ""}</div>`;
        })
        .join("")}
      ${peak ? "" : '<p class="empty">この期間の遊技記録はまだありません</p>'}
    </div>
  </div>`;
}
function table(s: Stats) {
  return `<details><summary>日別の集計を見る</summary><div class="scroll"><table>
    <thead><tr><th>日付</th><th>人数</th><th>新規</th><th>再訪・既存</th><th>手動</th>
    <th>オート</th><th>合計</th><th>遊技時間</th></tr></thead>
    <tbody>${s.daily
      .toReversed()
      .map(
        (d) => `<tr><th>${date(d.day)}</th>
      <td>${n(d.newPlayers + d.returning)}人</td><td>${n(d.newPlayers)}人</td><td>${n(d.returning)}人</td>
      <td>${n(d.manual)}G</td><td>${n(d.auto)}G</td><td>${n(d.games)}G</td><td>${duration(d.ms)}</td></tr>`,
      )
      .join("")}
    </tbody></table></div></details>`;
}
function split(
  label: string,
  manual: number,
  auto: number,
  format: (x: number) => string,
) {
  const total = manual + auto;
  return `<div class="split"><div class="row"><b>${label}</b><strong>${format(total)}</strong></div>
    <div class="track"><i style="width:${total ? (100 * manual) / total : 0}%"></i><i style="width:${total ? (100 * auto) / total : 0}%"></i></div>
    <div class="row legend"><span>手動　${format(manual)}</span><span>オート　${format(auto)}</span></div></div>`;
}
export function render(s: Stats, metric: Metric, now: number) {
  const p = s.period;
  const url = (days: number, key: string) => `?days=${days}&amp;metric=${key}`;
  const link = (days: number, key: string, label: string) =>
    `<a href="${url(days, key)}"${days === s.range && key === metric ? ' aria-current="page"' : ""}>${label}</a>`;
  const stamp = new Date(now).toLocaleString("ja-JP", {
    timeZone: "Asia/Tokyo",
    dateStyle: "medium",
    timeStyle: "medium",
  });
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>遊技レポート | スロットめるちゃも</title><link rel="icon" href="${icon}"><style>${css}</style></head><body>
  <header><div class="brand"><img src="${icon}" alt=""><div><small>スロットめるちゃも</small><h1>遊技レポート</h1></div></div>
  <div class="tools"><time>${stamp} JST</time>
    <a href="${url(s.range, metric)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
    <path d="M21 4v6h-6M21 10a9 9 0 1 0 0 5"/></svg>更新</a></div></header>
  <main><section class="ticket" aria-label="遊技人数">
    ${["今日", "直近7日", "直近30日", "累計"]
      .map(
        (title, i) => `<div><span>${title}</span>
      <strong>${n(s.online[i] ?? s.total)}<small>人</small></strong></div>`,
      )
      .join("")}
  </section>
  <div class="heading"><div><h2>遊技の推移</h2><small>${date(s.daily[0].day)} ～ ${date(s.daily.at(-1)!.day)} ・ 今日を含む</small></div>
    <nav aria-label="集計期間">${[7, 30, 90].map((days) => link(days, metric, days + "日")).join("")}</nav></div>
  <section class="paper">
    <div class="trend"><div class="graph">
      <nav aria-label="表示項目">${Object.entries(metrics)
        .map(([k, v]) => link(s.range, k, v))
        .join("")}</nav>
      ${chart(s, metric)}
    </div>
    <aside>
      <div class="row"><b>期間内の人数</b><strong>${n(s.count)}人</strong></div>
      <p>新規 ${n(s.newPlayers)}人　再訪・既存 ${n(s.count - s.newPlayers)}人</p>
      ${split("ゲーム数", p.manual, p.auto, (x) => n(x) + "G")}
      ${split("遊技時間", p.manualMs, p.autoMs, duration)}
    </aside></div>
    <div class="averages">
      <div>1人あたりのゲーム数　<span>平均 <b>${s.count ? n(p.games / s.count) + "G" : "—"}</b>　中央値 <b>${s.count ? n(s.medianGames) + "G" : "—"}</b></span></div>
      <div>1人あたりの遊技時間　<span>平均 <b>${s.count ? duration(p.ms / s.count) : "—"}</b>　中央値 <b>${s.count ? duration(s.medianMs) : "—"}</b></span></div>
    </div>${table(s)}
  </section>
  <div class="heading"><h2>継続と達成</h2><small>全期間 ・ ${n(s.total)}人</small></div>
  <div class="paper">
    <div class="retention"><div><h3>継続率</h3><p>新規のうち、該当日が過ぎた人が対象</p></div>
      ${s.retention
        .map(
          ({
            after,
            hits,
            base,
          }) => `<div><b>${after === 1 ? "翌日" : after + "日後"}</b>
        <strong>${pct(hits, base)}</strong><small>${n(hits)} / ${n(base)}人</small></div>`,
        )
        .join("")}
    </div>
    <div class="goals">
      <section><h3>累計ゲーム数の到達率</h3><p>計測開始後の合計 ${n(s.lifetime.games)}G ・ ${duration(s.lifetime.ms)}</p>
        ${s.milestones.map(({ games, hits }) => progress(n(games) + "G", hits, s.total)).join("")}</section>
      <section><h3>遊技中の達成率</h3><p>保存済みの実績を含む</p>
        ${s.goals.map(({ name, hits }) => progress(name, hits, s.total)).join("")}</section>
    </div>
  </div>
  <footer>人数はブラウザごとの推計です。集計前に遊んでいた ${n(s.priorCount)}人の過去分 ${n(s.priorGames)}G は合計と到達率に含みません。
    <br>日付は日本時間です。遊技時間は画面を離れた時間や30秒を超す操作間隔を除いた概算です。</footer>
  </main></body></html>`;
}
