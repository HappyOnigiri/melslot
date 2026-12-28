import { japanDay, type PlayDay, type PlayReport } from "./model.ts";

const key = "melslot.usage.v1";
const off = "melslot.usage.off";
type RecordDay = PlayDay & { pending: boolean };
type History = { player: string; prior: number; days: RecordDay[] };
type Environment = {
  storage: () => Pick<Storage, "getItem" | "setItem" | "removeItem">;
  send: (report: PlayReport) => Promise<boolean>;
  now: () => number;
  uuid: () => string;
};

function isHistory(h: unknown): h is History {
  return (
    !!h &&
    typeof h === "object" &&
    "player" in h &&
    typeof h.player === "string" &&
    "prior" in h &&
    Number.isSafeInteger(h.prior) &&
    "days" in h &&
    Array.isArray(h.days) &&
    h.days.every(
      (d) =>
        d &&
        typeof d.pending === "boolean" &&
        [d.day, d.manual, d.auto, d.manualMs, d.autoMs, d.goals].every(
          Number.isSafeInteger,
        ),
    )
  );
}

export function tracker({ storage, send, now, uuid }: Environment) {
  let last: number | undefined;
  let previousAuto: boolean | undefined;
  let disabled = false;
  function enabled() {
    try {
      return !disabled && !storage().getItem(off);
    } catch {
      return false;
    }
  }
  function setEnabled(value: boolean) {
    disabled = !value;
    pause();
    try {
      if (value) storage().removeItem(off);
      else {
        storage().setItem(off, "1");
        storage().removeItem(key);
      }
      return true;
    } catch {
      return false;
    }
  }
  function read(today: number) {
    const raw = storage().getItem(key);
    if (!raw) return undefined;
    try {
      const history: unknown = JSON.parse(raw);
      if (!isHistory(history)) return undefined;
      history.days = history.days.filter(
        (d) =>
          d.day > today - 90 &&
          d.day <= today &&
          (d.pending || d.day === today),
      );
      return history;
    } catch {
      return undefined;
    }
  }
  function persist(history: History) {
    storage().setItem(key, JSON.stringify(history));
  }
  async function flush() {
    try {
      if (!enabled()) return;
      const history = read(japanDay(now()));
      if (!history) return;
      const days = history.days
        .filter((d) => d.pending)
        .map(({ day, manual, auto, manualMs, autoMs, goals }) => ({
          day,
          manual,
          auto,
          manualMs,
          autoMs,
          goals,
        }));
      if (
        !days.length ||
        !(await send({ player: history.player, prior: history.prior, days }))
      )
        return;
      // New games or an opt-out can arrive while a request is in flight.
      const current = read(japanDay(now()));
      if (!current || current.player !== history.player || !enabled()) return;
      for (const d of current.days) {
        const sent = days.find((row) => row.day === d.day);
        if (sent && sent.manual === d.manual && sent.auto === d.auto)
          d.pending = false;
      }
      persist(current);
    } catch {
      /* Keep pending counters for the next connection. */
    }
  }
  function pause() {
    last = previousAuto = undefined;
  }
  function lever(auto: boolean) {
    const time = now();
    if (last === undefined || previousAuto !== auto || time - last > 30000)
      last = time;
  }
  function finish(auto: boolean, prior: number, goals: number) {
    const time = now();
    const elapsed = last === undefined ? 0 : time - last;
    previousAuto = auto;
    last = time;
    try {
      if (!enabled()) return;
      const day = japanDay(time);
      const history = read(day) ?? { player: uuid(), prior, days: [] };
      let row = history.days.find((d) => d.day === day);
      if (!row) {
        row = {
          day,
          manual: 0,
          auto: 0,
          manualMs: 0,
          autoMs: 0,
          goals: 0,
          pending: true,
        };
        history.days.push(row);
      }
      row[auto ? "auto" : "manual"]++;
      if (elapsed > 0 && elapsed <= 30000)
        row[auto ? "autoMs" : "manualMs"] += Math.min(
          elapsed,
          86400000 - row.manualMs - row.autoMs,
        );
      row.goals |= goals;
      row.pending = true;
      persist(history);
      if (row.manual + row.auto === 1) void flush();
    } catch {
      /* Play and save are independent of telemetry storage. */
    }
  }
  return { enabled, setEnabled, flush, lever, finish, pause };
}
