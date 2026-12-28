import { asset } from "../files.ts";
import { $, element } from "../dom.ts";

// Show the machine with its crown instead of the menu. A press on the crown or
// on the same tile brings the menu back.
export function wholeCabinet() {
  const main = element("main");
  for (const [name, file] of [
    ["housing", "housing"],
    ["pillar", "housing-pillar"],
    ["plume", "housing-plume"],
    ["crest", "housing-crest"],
  ]) {
    // CSS resolves relative URLs against the stylesheet that uses the variable.
    const url = new URL(asset("posters/" + file + ".webp"), document.baseURI);
    main.style.setProperty("--whole-" + name, `url("${url.href}")`);
  }
  const tile = $("showWhole");
  const crest = document.createElement("i");
  crest.className = "crest";
  const back = document.createElement("button");
  back.id = "wholeBack";
  back.setAttribute("aria-label", "上部メニューに戻す");
  const show = (on: boolean) => {
    main.toggleAttribute("data-whole", on);
    tile.setAttribute("aria-pressed", String(on));
    if (on) {
      element(".housing").append(crest);
      element("header").after(back);
    } else {
      crest.remove();
      back.remove();
    }
  };
  back.onclick = () => show(false);
  return () => show(!main.hasAttribute("data-whole"));
}
