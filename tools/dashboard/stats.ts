import { goalNames, type PlayDay } from "../../src/usage/model.ts";

export type Row = PlayDay & { player: string; prior: number };

function totals() {
  return { manual: 0, auto: 0, manualMs: 0, autoMs: 0, games: 0, ms: 0 };
}
function add(to: ReturnType<typeof totals>, row: PlayDay) {
  to.manual += row.manual;
  to.auto += row.auto;
  to.manualMs += row.manualMs;
  to.autoMs += row.autoMs;
  to.games += row.manual + row.auto;
  to.ms += row.manualMs + row.autoMs;
}
function median(values: number[]) {
  if (!values.length) return 0;
  values.sort((a, b) => a - b);
  const mid = Math.floor(values.length / 2);
  return values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
}
function player() {
  return {
    first: Infinity,
    last: -Infinity,
    prior: 0,
    games: 0,
    goals: 0,
    days: new Set<number>(),
    period: totals(),
  };
}
export function summarize(rows: Row[], today: number, range: number) {
  const daily = Array.from({ length: range }, (_, i) => ({
    day: today - range + i + 1,
    newPlayers: 0,
    returning: 0,
    ...totals(),
  }));
  const players = new Map<string, ReturnType<typeof player>>();
  const period = totals();
  const lifetime = totals();
  for (const row of rows) {
    if (row.day > today) continue;
    const p = players.get(row.player) ?? player();
    players.set(row.player, p);
    if (row.day < p.first) {
      p.first = row.day;
      p.prior = row.prior;
    }
    p.last = Math.max(p.last, row.day);
    p.days.add(row.day);
    p.games += row.manual + row.auto;
    p.goals |= row.goals;
    add(lifetime, row);
    const d = daily[row.day - daily[0].day];
    if (d) {
      add(d, row);
      add(period, row);
      add(p.period, row);
    }
  }
  const all = [...players.values()];
  for (const p of all) {
    for (const day of p.days) {
      const d = daily[day - daily[0].day];
      if (d) d[p.first === day && p.prior === 0 ? "newPlayers" : "returning"]++;
    }
  }
  const active = all.filter((p) => p.period.games);
  const count = active.length;
  const newPlayers = active.filter(
    (p) => p.first >= daily[0].day && !p.prior,
  ).length;
  const prior = all.filter((p) => p.prior > 0);
  const retention = [1, 7, 30].map((after) => {
    const cohort = all.filter((p) => !p.prior && p.first + after < today);
    return {
      after,
      base: cohort.length,
      hits: cohort.filter((p) => p.days.has(p.first + after)).length,
    };
  });
  const milestones = [1, 100, 200, 600, 1000, 6000, 10000, 100000, 1000000].map(
    (games) => ({
      games,
      hits: all.filter((p) => p.games >= games).length,
    }),
  );
  const goals = goalNames.map((name, i) => ({
    name,
    hits: all.filter((p) => p.goals & (1 << i)).length,
  }));
  return {
    daily,
    period,
    lifetime,
    range,
    count,
    newPlayers,
    medianMs: median(active.map((p) => p.period.ms)),
    medianGames: median(active.map((p) => p.period.games)),
    total: all.length,
    online: [1, 7, 30].map((n) => all.filter((p) => p.last > today - n).length),
    priorCount: prior.length,
    priorGames: prior.reduce((a, p) => a + p.prior, 0),
    retention,
    milestones,
    goals,
  };
}
export type Stats = ReturnType<typeof summarize>;
