import { $, element, type Action, type PageBack } from "./dom.ts";

// Drain the modal's close event before setting up the requested page.
// Give that page priority over a second unlock on the same game.
let requested: Action | undefined;
export function openFromIntro(open: Action) {
  requested = open;
  $("panel").close();
}

export function installCabinetPanel({
  beforeOpen,
  afterOpen,
  afterClose,
}: {
  beforeOpen: () => boolean;
  afterOpen: Action;
  afterClose: Action;
}) {
  const panel = $("panel");
  // The scenes behind stand still. Asking for an open dialog with :has() would
  // check the whole cabinet again after every change to it.
  // The close event comes a task late, so watch the attribute itself.
  new MutationObserver(() =>
    element("main").toggleAttribute("data-covered", panel.open),
  ).observe(panel, { attributeFilter: ["open"] });

  document.addEventListener("keydown", (event) => {
    if (
      event.defaultPrevented ||
      event.key !== "Escape" ||
      !panel.matches("[open][data-page]")
    )
      return;
    event.preventDefault();
    // WebKit can move focus outside a sheet on a pointer click.
    const photo = panel.querySelector<HTMLButtonElement>(
      "#photoSheet:not([hidden]) #hidePhoto",
    );
    if (photo) photo.click();
    else panel.close();
  });
  panel.onclose = () => {
    const target = requested;
    requested = undefined;
    if (panel.open) return;
    $("ok").inert = false;
    if (target) {
      target();
      if (panel.open) return;
    }
    if (panel.dataset.page === "menu") $("menu").focus();
    if (panel.dataset.page === "skills") $("skills").focus();
    if (panel.dataset.page === "shop") $("shop").focus();
    if (panel.dataset.page === "data") $("menu").focus();
    if (panel.dataset.page === "album") $("album").focus();
    afterClose();
  };

  return (
    title: string,
    html: string,
    page?: "menu" | "album" | "data" | "skills" | "shop",
    back?: PageBack,
  ) => {
    if (!beforeOpen()) return;
    if (panel.open && panel.hasAttribute("data-page") !== !!page) panel.close();
    if (page) panel.dataset.page = page;
    else panel.removeAttribute("data-page");
    $("content").innerHTML =
      (back
        ? '<button type="button" class="page-back" id="' +
          back.id +
          '" aria-label="' +
          (back.label ?? "遊技データに戻る") +
          '">‹ 戻る</button>'
        : "") +
      '<h2 id="panelTitle">' +
      title +
      "</h2>" +
      (page === "data" ? '<div class="page-body">' + html + "</div>" : html);
    if (back) $(back.id).onclick = back.action;
    if (page) {
      panel.show();
      $(back?.id ?? "ok").focus();
    } else panel.showModal();
    panel.scrollTop = 0;
    afterOpen();
  };
}

let warningTimer: ReturnType<typeof setTimeout>;
export function clearWarning() {
  clearTimeout(warningTimer);
  $("warning").hidden = true;
}
export function warn(text: string) {
  clearTimeout(warningTimer);
  $("warning").textContent = text;
  $("warning").hidden = false;
  warningTimer = setTimeout(() => {
    $("warning").hidden = true;
  }, 5000);
}
