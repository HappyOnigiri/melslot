import { execFileSync, spawn } from "node:child_process";
import { createServer } from "node:http";
import { createClient } from "@libsql/client/http";
import { japanDay } from "../../src/usage/model.ts";
import { summarize, type Row } from "./stats.ts";
import { render } from "./view.ts";

function turso(...args: string[]) {
  return execFileSync("turso", ["db", ...args], {
    encoding: "utf8",
    timeout: 20000,
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

let credentials: { url: string; authToken: string; renew: number } | undefined;
function connection() {
  if (!credentials || Date.now() >= credentials.renew)
    credentials = {
      renew: Date.now() + 23 * 3600000,
      url: turso("show", "melslot", "--http-url"),
      authToken: turso(
        "tokens",
        "create",
        "melslot",
        "--read-only",
        "--expiration",
        "1d",
      ),
    };
  return createClient({
    url: credentials.url,
    authToken: credentials.authToken,
  });
}
async function load() {
  const db = connection();
  const rows: Row[] = [];
  try {
    for (;;) {
      const cursor = rows.at(-1);
      const page = await db.execute({
        sql: `SELECT player, day, prior, manual, auto, manual_ms AS manualMs, auto_ms AS autoMs, goals
          FROM play_days WHERE (player, day) > (?, ?) ORDER BY player, day LIMIT 1000`,
        args: [cursor?.player ?? "", cursor?.day ?? 0],
      });
      for (const row of page.rows) {
        if (typeof row.player !== "string") throw Error("invalid player");
        rows.push({
          player: row.player,
          day: Number(row.day),
          prior: Number(row.prior),
          manual: Number(row.manual),
          auto: Number(row.auto),
          manualMs: Number(row.manualMs),
          autoMs: Number(row.autoMs),
          goals: Number(row.goals),
        });
      }
      if (page.rows.length < 1000) return rows;
    }
  } finally {
    db.close();
  }
}

const host = "127.0.0.1";
const port = 4317;
const url = `http://${host}:${port}/`;
let pending: Promise<Row[]> | undefined;
const server = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'none'; img-src data:; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
  );
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  if (
    req.headers.host !== `${host}:${port}` ||
    req.method !== "GET" ||
    (req.headers["sec-fetch-mode"] !== "navigate" &&
      ["cross-site", "same-site"].includes(
        String(req.headers["sec-fetch-site"]),
      ))
  ) {
    res.writeHead(403).end();
    return;
  }
  if (req.url !== "/" && !req.url?.startsWith("/?")) {
    res.writeHead(404).end();
    return;
  }
  const path = new URL(req.url, url);
  const range = Number(path.searchParams.get("days"));
  const metric = path.searchParams.get("metric");
  try {
    pending ??= load().finally(() => {
      pending = undefined;
    });
    const rows = await pending;
    const now = Date.now();
    const stats = summarize(
      rows,
      japanDay(now),
      [7, 30, 90].includes(range) ? range : 30,
    );
    res.end(
      render(
        stats,
        metric === "games" || metric === "time" ? metric : "people",
        now,
      ),
    );
  } catch {
    const error =
      "集計を読み込めませんでした。turso auth login とネットワーク接続を確認し、ページを再読み込みしてください。";
    console.error(error);
    res.writeHead(503).end(error);
  }
});
server.on("error", () => {
  console.error(
    `起動できません。既に起動している場合は ${url} を開いてください。`,
  );
  process.exitCode = 1;
});
server.listen(port, host, () => {
  console.log(`遊技レポート  ${url}  （Ctrl+C で終了）`);
  if (process.argv.includes("--no-open")) return;
  const command =
    process.platform === "darwin"
      ? "open"
      : process.platform === "win32"
        ? "explorer.exe"
        : "xdg-open";
  spawn(command, [url], { stdio: "ignore" }).on("error", () =>
    console.log(`ブラウザで ${url} を開いてください。`),
  );
});
