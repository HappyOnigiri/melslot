const paths = {
  bag: "M4 7h16l1.1 13a1.5 1.5 0 0 1-1.5 1.5H4.4A1.5 1.5 0 0 1 3 20L4 7ZM8 10V6a4 4 0 0 1 8 0v4",
  book: "M12 5q-5-3-10-1v15q6-2 10 1 4-3 10-1V4q-5-2-10 1v15",
  hanger:
    "M9.2 6a2.9 2.9 0 1 1 4.4 2.5C12 9.4 12 10 12 11L2.7 17a1.2 1.2 0 0 0 .8 2.2h17a1.2 1.2 0 0 0 .8-2.2L12 11",
  next: "m9 5 7 7-7 7",
  expand: "M15 4h5v5M9 4H4v5m11 11h5v-5M9 20H4v-5",
  cross: "M5 5l14 14M19 5 5 19",
  arrow: "M2 12h19m-7.5-7.5L21 12l-7.5 7.5",
  done: "m4 12 5 5L20 6",
  minus: "M5 12H19",
  plus: "M5 12H19M12 5V19",
};

export function icon(name: keyof typeof paths | "store" | "note") {
  const shape =
    name === "store"
      ? '<use href="#shopIcon"/>'
      : name === "note"
        ? '<path fill="currentColor" d="M18 18V7.5L9 10v8c0 4-8 6-8 2s5-4.5 6-4.5V5l13-3.5v14c0 5-8 6-8 2s5-4.5 6-4.5Z"/>'
        : `<path d="${paths[name]}"/>`;
  return `<svg class="ico" aria-hidden="true" viewBox="0 0 24 24">${shape}</svg>`;
}

export const coin = `<svg class="coin" aria-hidden="true" viewBox="0 0 40 40" stroke-width="1.6">
  <circle cx="20" cy="21.6" r="17.6" fill="#dc7709" stroke="#b46a14"/>
  <circle cx="20" cy="18.5" r="16.8" fill="#ffe474" stroke="#ca7712"/>
  <circle cx="20" cy="18.5" r="12.7" fill="#ffca30" stroke="#e49716"/>
  <path d="M5 17q2-12 14-13m9 26 5-5" stroke="#fff9c5" stroke-width="2.7"/>
  <path d="M20 9l3 6 6.5.9-4.8 4.6 1.1 6.5L20 24l-5.8 3 1.1-6.5-4.8-4.6L17 15Z" stroke="#dc830b" fill="#fff7b0"/>
</svg>`;
