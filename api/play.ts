import process from "node:process";
import { createClient } from "@libsql/client/http";
import type { InStatement } from "@libsql/client/http";
import type { PlayDay, PlayReport } from "../src/usage/model.ts";

// A single statement also covers offline play across midnight. Componentwise
// maxima make repeated, out-of-order and concurrent deliveries idempotent.
export function statement({ player, prior, days }: PlayReport): InStatement {
  return {
    sql: `INSERT INTO play_days (player, day, prior, manual, auto, manual_ms, auto_ms, goals)
      VALUES ${days.map(() => "(?,?,?,?,?,?,?,?)").join(",")}
      ON CONFLICT(player, day) DO UPDATE SET
        manual = max(manual, excluded.manual), auto = max(auto, excluded.auto),
        manual_ms = max(manual_ms, excluded.manual_ms), auto_ms = max(auto_ms, excluded.auto_ms),
        goals = goals | excluded.goals
      WHERE excluded.manual > manual OR excluded.auto > auto
         OR excluded.manual_ms > manual_ms OR excluded.auto_ms > auto_ms
         OR (excluded.goals | goals) != goals`,
    args: days.flatMap((d) => [
      player,
      d.day,
      prior,
      d.manual,
      d.auto,
      d.manualMs,
      d.autoMs,
      d.goals,
    ]),
  };
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
const uint = (n: unknown): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
function validDay(d: unknown, today: number): d is PlayDay {
  return (
    object(d) &&
    Object.keys(d).length === 6 &&
    uint(d.day) &&
    d.day <= today &&
    d.day > today - 90 &&
    uint(d.manual) &&
    uint(d.auto) &&
    d.manual + d.auto > 0 &&
    d.manual + d.auto <= 4000000 &&
    uint(d.manualMs) &&
    uint(d.autoMs) &&
    d.manualMs + d.autoMs <= 86400000 &&
    (d.manual > 0 || !d.manualMs) &&
    (d.auto > 0 || !d.autoMs) &&
    uint(d.goals) &&
    d.goals <= 255
  );
}
function valid(r: unknown): r is PlayReport {
  const today = Math.floor((Date.now() + 9 * 3600000) / 86400000);
  return (
    object(r) &&
    Object.keys(r).length === 3 &&
    typeof r.player === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
      r.player,
    ) &&
    uint(r.prior) &&
    Array.isArray(r.days) &&
    r.days.length > 0 &&
    r.days.length <= 90 &&
    r.days.every(
      (d, i, days) => validDay(d, today) && (!i || days[i - 1].day < d.day),
    )
  );
}

async function write(report: PlayReport) {
  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;
  if (!url || !authToken) throw Error("missing database configuration");
  const db = createClient({ url, authToken });
  try {
    await db.execute(statement(report));
  } finally {
    db.close();
  }
}

export async function receive(request: Request, store = write) {
  const reply = (status: number) =>
    new Response(null, { status, headers: { "Cache-Control": "no-store" } });
  if (request.method !== "POST") return reply(405);
  if (request.headers.get("origin") !== "https://melslot.vercel.app")
    return reply(403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return reply(415);
  if (Number(request.headers.get("content-length")) > 16384) return reply(413);
  let data: unknown;
  try {
    const body = await request.text();
    if (body.length > 16384) return reply(413);
    data = JSON.parse(body);
  } catch {
    return reply(400);
  }
  if (!valid(data)) return reply(400);
  try {
    await store(data);
    return reply(204);
  } catch {
    console.error("遊技集計を保存できませんでした");
    return reply(503);
  }
}

export default {
  fetch(request: Request) {
    return receive(request);
  },
};
