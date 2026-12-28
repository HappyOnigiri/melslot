import type { Action, DataDialog } from "./dom.ts";
import { asset } from "./files.ts";
import {
  curtainIds,
  curtains,
  isPremiere,
  premiereIds,
  premieres,
  type PictureLog,
} from "./premiere.ts";

const number = (n: number) => n.toLocaleString("ja-JP");
const art = { ...premieres, ...curtains };
type Id = keyof typeof art;

function group(
  counts: PictureLog["counts"],
  heading: string,
  ids: Id[],
  normal: number,
  guide: string,
) {
  const total = ids.reduce((sum, id) => sum + (counts[id] ?? 0), normal);
  const rows = ids
    .filter((id) => counts[id])
    .map((id) => {
      const { title, hint, art: path } = art[id];
      const src = asset(path + ".webp");
      return (
        '<details><summary><img alt="" src="' +
        src +
        '"><span>' +
        title +
        "<small>" +
        hint +
        "</small></span><b>" +
        number(counts[id]!) +
        '回</b></summary><img alt="' +
        title +
        '" src="' +
        src +
        '"></details>'
      );
    });
  return (
    "<h3>" +
    heading +
    "　" +
    number(total) +
    "回</h3>" +
    '<p class="hint">' +
    guide +
    "</p>" +
    rows.join("") +
    (total
      ? '<div class="ordinary">通常の絵<span>' +
        number(normal) +
        "回</span></div>"
      : "")
  );
}

function history(recent: PictureLog["recent"]) {
  if (!recent.length) return "";
  return (
    "<h3>直近の絵　" +
    recent.length +
    "件</h3>" +
    '<table class="counts"><tbody>' +
    recent
      .map(({ id, g }) => {
        const bonus = id === "bonus" || isPremiere(id);
        const name = id === "bonus" || id === "end" ? "通常" : art[id].title;
        return (
          "<tr><th>" +
          number(g) +
          "G</th><td>" +
          (bonus ? "告知" : "終演") +
          "</td><td>" +
          name +
          "</td></tr>"
        );
      })
      .join("") +
    "</tbody></table>"
  );
}

export function picturePanel(
  log: PictureLog | undefined,
  dialog: DataDialog,
  back: Action,
  underground: boolean,
) {
  const counts = log?.counts ?? {};
  dialog(
    "設定示唆イラスト",
    '<div id="pictureAlbum"><p>今の台で出た特別な絵をタップすると、拡大できます。</p>' +
      group(
        counts,
        "ボーナス確定",
        premiereIds,
        counts.bonus ?? 0,
        "ソロ絵のうち、奇数設定ならめるが7割、偶数設定ならナギが7割です。どの絵でも設定は確定しません。",
      ) +
      group(
        counts,
        "ライブ終演",
        curtainIds,
        counts.end ?? 0,
        underground
          ? "裏カジノでは設定が確定する絵は出ません。"
          : "特別な絵が出ると、設定4以上が確定します。",
      ) +
      history(log?.recent ?? []) +
      (underground
        ? '<p class="hint">台を移動しても、入れ替えまでこの台の記録は残ります。</p></div>'
        : '<p class="hint">演出を省略したオート中も集計します。台を移動すると、この記録はリセットされます。</p></div>'),
    { id: "returnStats", action: back },
  );
}
