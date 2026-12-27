import { mkdirSync, writeFileSync, realpathSync } from "node:fs";
import { report } from "./generate.ts";
const html = await report(Number(process.env.GAMES ?? 100_000));
const path = "tmp/settings-report/report.html";
mkdirSync("tmp/settings-report", { recursive: true });
writeFileSync(path, html);
console.log(realpathSync(path));
