import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { artwork, productStyles } from "./art.ts";
import {
  productionSetting,
  defaultSetting,
} from "../../src/engine/parameters/roles.ts";
import { shop, skillTables, achievements, definitions } from "./catalog.ts";
import { basic, ordinary, live } from "./lottery.ts";
import { bonus } from "./bonus.ts";
import { estimates } from "./tables.ts";

export async function report(games: number) {
  const groups = {
    突入率の試算: estimates(games),
    "交換所・カジノ": shop,
    "小役・配当": basic,
    "通常時・練習": ordinary,
    "CZ・ST・AT": live,
    "ボーナス・上乗せ": bonus,
    スキル: skillTables,
    実績: achievements,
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
    art: artwork(),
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
  return template
    .replace("/*PRODUCT*/", productStyles)
    .replace("<!--DATA-->", () =>
      JSON.stringify(data).replaceAll("<", "\\u003c"),
    );
}
