/** What the lamps inside the cabinet show: the pillars and the top feathers on
 * both sides and the ring around the reels. Runs in the page. */
export function readLamps() {
  const read = (node: Element) => {
    const body = getComputedStyle(node);
    const band = getComputedStyle(node, "::before");
    return {
      tint: body.backgroundColor,
      level: body.opacity,
      answer: body.animationName,
      name: band.animationName,
      duration: parseFloat(band.animationDuration),
      count: band.animationIterationCount,
      play: band.animationPlayState,
      band: band.backgroundImage,
    };
  };
  const [left, right, topLeft, topRight, ring] = Array.from(
    document.querySelectorAll(".housing > i"),
    read,
  );
  return { left, right, topLeft, topRight, ring };
}
export type Lamps = ReturnType<typeof readLamps>;
