import { openRecord, sealRecord } from "../src/save-codec.ts";
import { initial } from "../src/engine/game.ts";
import { forceNext } from "./debug.ts";
import { test, expect } from "./fixtures.ts";
import fs from "node:fs/promises";

test("引き継ぎは最新の選択だけを表示し、取消・閉じる操作の後は復活しない", async ({
  page,
}) => {
  await page.goto("/");
  await page.click("#menu");
  await page.click("#data");
  await page.click("#transfer");
  const s = initial();
  const transfer = () =>
    sealRecord(JSON.stringify({ s, sound: false }), "transfer", true);
  const first = transfer();
  s.coins += 12;
  s.totalOut += 12;
  const second = transfer();
  const results = await page.evaluate(
    async ({ first: older, second: latest }) => {
      const input = document.querySelector<HTMLInputElement>("#saveFile")!;
      const info = document.querySelector<HTMLElement>("#importInfo")!;
      const select = (text: () => Promise<string>) => {
        const file = new File([], "save.melslot");
        file.text = text;
        const data = new DataTransfer();
        data.items.add(file);
        input.files = data.files;
        return input.onchange!.call(input, new Event("change"));
      };
      const read = () => ({
        buttons: info.querySelectorAll("#confirmImport").length,
        text: info.textContent,
      });
      const states = [];
      await select(async () => older);
      const olderButton =
        info.querySelector<HTMLButtonElement>("#confirmImport")!;
      const original = Object.getOwnPropertyDescriptor(
        Storage.prototype,
        "setItem",
      )!;
      Storage.prototype.setItem = () => {
        throw new DOMException("Storage full", "QuotaExceededError");
      };
      try {
        const saving = olderButton.onclick!.call(
          olderButton,
          new PointerEvent("click"),
        );
        await select(async () => latest);
        await saving;
        states.push(read());
      } finally {
        Object.defineProperty(Storage.prototype, "setItem", original);
      }
      for (const end of ["success", "failure", "cancel", "picker", "close"]) {
        let resolve!: (value: string) => void;
        let reject!: (error: Error) => void;
        const deferred = new Promise<string>((done, fail) => {
          resolve = done;
          reject = fail;
        });
        const pending = select(() => deferred);
        if (end === "picker") input.dispatchEvent(new Event("cancel"));
        else if (end !== "close") await select(async () => latest);
        if (end === "cancel") {
          const accept =
            info.querySelector<HTMLButtonElement>("#confirmImport")!;
          info.querySelector<HTMLButtonElement>("#cancelImport")!.click();
          accept.click();
        }
        if (end === "close")
          document.querySelector<HTMLDialogElement>("#panel")!.close();
        if (end === "failure") reject(new Error("read failed"));
        else resolve(older);
        await pending;
        states.push(read());
      }
      return states;
    },
    { first, second },
  );
  for (const result of results.slice(0, 3)) {
    expect(result.buttons).toBe(1);
    expect(result.text).toContain("512 枚");
  }
  for (const result of results.slice(3))
    expect(result).toEqual({ buttons: 0, text: "" });
  await expect(page.locator("#coins")).toHaveText("500");
  await page.click("#menu");
  await page.click("#data");
  await page.click("#transfer");
  await page.setInputFiles("#saveFile", {
    name: "save.melslot",
    mimeType: "application/json",
    buffer: Buffer.from(second),
  });
  await page.click("#confirmImport");
  await expect(page.locator("#coins")).toHaveText("512");
});
test("途中データを書き出し、読込取消後も元の記録を保持、確認後に復元", async ({
  page,
}, testInfo) => {
  await page.goto("/");

  await forceNext(page, "common");
  await page.click("#lowerPanel");
  await page.keyboard.press("2");
  await page.click("#menu");
  await page.click("#data");
  await page.click("#transfer");
  const download = page.waitForEvent("download");
  await page.click("#exportSave");
  const save = await download;
  expect(save.suggestedFilename()).toMatch(/^melslot-.*G\.melslot$/);
  const path = testInfo.outputPath("save.melslot");
  await save.saveAs(path);
  const raw = await fs.readFile(path, "utf8");
  const copy = JSON.parse(openRecord(raw, "transfer", true));
  expect(copy.s.spin.stopped).toEqual([1]);
  expect(copy).not.toHaveProperty("fast");
  expect(copy.s).not.toHaveProperty("started");
  await page.keyboard.press("Escape");
  await page.keyboard.press("1");
  await page.keyboard.press("3");
  await expect(page.locator("#coins")).toHaveText("512");
  await page.click("#menu");
  await page.click("#data");
  await page.click("#transfer");
  await page.setInputFiles("#saveFile", {
    name: "invalid.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await expect(page.locator("#importInfo")).toContainText("読み込めません");
  await expect(page.locator("#importInfo")).toContainText(await page.title());
  await page.setInputFiles("#saveFile", path);
  await expect(page.locator("#importInfo")).toContainText("497 枚");
  await page.click("#cancelImport");
  await expect(page.locator("#coins")).toHaveText("512");
  await page.setInputFiles("#saveFile", path);
  await page.click("#confirmImport");
  await page.reload();
  await expect(page.locator("#coins")).toHaveText("497");
  await expect(page.getByLabel("中リール停止")).toBeDisabled();
  await expect(page.locator(".stops button:enabled")).toHaveCount(2);
  await page.keyboard.press("1");
  await page.keyboard.press("3");
  await expect(page.locator("#coins")).toHaveText("512");
  await expect(page.locator("#games")).toHaveText("1");
});
