import { execFileSync } from "node:child_process";
import { readFileSync, mkdirSync, writeFileSync, realpathSync } from "node:fs";
import {
  productionSetting,
  defaultSetting,
} from "../../src/engine/parameters/roles.ts";
import { shop, progression, definitions } from "./catalog.ts";
import { basic, ordinary, live } from "./lottery.ts";
import { bonus } from "./bonus.ts";
import { estimates } from "./tables.ts";

const games = Number(process.env.GAMES ?? 100_000);
const groups = {
  突入率の試算: estimates(games),
  "交換所・カジノ": shop,
  "小役・配当": basic,
  "通常時・練習": ordinary,
  "CZ・ST・AT": live,
  "ボーナス・上乗せ": bonus,
  "スキル・実績": progression,
  定義値一覧: await definitions(),
};
function revision() {
  try {
    const git = (...args: string[]) =>
      execFileSync("git", args, {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim();
    return (
      git("rev-parse", "--short", "HEAD") +
      (git("status", "--porcelain", "--", "src", "tools/settings-report")
        ? " + 作業中の変更"
        : "")
    );
  } catch {
    return "ローカル版";
  }
}
const data = {
  groups,
  productionSetting,
  defaultSetting,
  revision: revision(),
  date: new Date().toLocaleString("ja-JP"),
};
const template = readFileSync(
  new URL("./report.html", import.meta.url),
  "utf8",
);
const html = template.replace("<!--DATA-->", () =>
  JSON.stringify(data).replaceAll("<", "\\u003c"),
);
const path = "tmp/settings-report/report.html";
mkdirSync("tmp/settings-report", { recursive: true });
writeFileSync(path, html);
console.log(realpathSync(path));
