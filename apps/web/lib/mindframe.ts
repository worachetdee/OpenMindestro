export type MindBand = {
  axis: "x" | "y";
  a: number;
  b: number;
};
export type MindInset = {
  left: number;
  top: number;
  right?: number;
  bottom?: number;
  band?: MindBand | null;
  fit?: {
    w: number;
    h: number;
  } | null;
  chromeLeft?: number;
  chromeRight?: number;
  chromeTop?: number;
};
const BAND_CLEAR = 20;
const BAND_CLEAR_BELOW = 48;
export function visibleFrame(
  cw: number,
  ch: number,
  inset: MindInset,
): {
  cw: number;
  ch: number;
  vw: number;
  vh: number;
  cx: number;
  cy: number;
} {
  const left = inset.left;
  const top = inset.top;
  const right = inset.right ?? 0;
  const bottom = inset.bottom ?? 0;
  let vw = Math.max(1, cw - left - right);
  let vh = Math.max(1, ch - top - bottom);
  let cx = left + vw / 2;
  let cy = top + vh / 2;
  const band = inset.band;
  if (band?.axis === "y" && cy > band.a - BAND_CLEAR_BELOW && cy < band.b + BAND_CLEAR) {
    cy = band.a - BAND_CLEAR_BELOW;
    vh = Math.max(1, 2 * Math.min(cy - top, ch - bottom - cy));
  }
  return { cw, ch, vw, vh, cx, cy };
}
export function headerFoot(panel: HTMLElement): number {
  const head = panel
    .closest("[data-mindspace]")
    ?.querySelector<HTMLElement>(
      "[data-space-header-row] [data-tab-head], html[data-duo] [data-space-pane-top]",
    );
  const origin = (panel.offsetParent ?? panel.parentElement)?.getBoundingClientRect();
  if (!head || !origin) return 0;
  return Math.max(0, Math.round(head.getBoundingClientRect().bottom - origin.top));
}
export function clearCard(
  card: {
    px: number;
    py: number;
    pw: number;
    ph: number;
  },
  node: {
    ax: number;
    ay: number;
    gap: number;
  },
  inset: MindInset,
  cw: number,
  ch: number,
  toolbarTop: number | null,
): {
  px: number;
  py: number;
} {
  const bottom = inset.bottom ?? 0;
  const band = inset.band;
  let { px, py } = card;
  if (bottom <= 0 && !band && toolbarTop === null) return { px, py };
  const { pw, ph } = card;
  const top = inset.top + 8;
  let floor = ch - bottom - 8;
  if (toolbarTop !== null && node.ay < toolbarTop) floor = Math.min(floor, toolbarTop - 8);
  if (node.ay <= ch && py + ph > floor) {
    const above = node.ay - node.gap - ph;
    py = above >= top ? above : Math.max(top, floor - ph);
  }
  if (band?.axis === "x" && px < band.b + 8 && px + pw > band.a - 8) {
    px = node.ax < (band.a + band.b) / 2 ? band.a - 8 - pw : band.b + 8;
    px = Math.max(inset.left + 8, Math.min(px, cw - (inset.right ?? 0) - 8 - pw));
  } else if (band?.axis === "y" && py < band.b + 8 && py + ph > band.a - 8) {
    py =
      node.ay < (band.a + band.b) / 2
        ? Math.max(top, Math.min(node.ay - node.gap - ph, band.a - 8 - ph))
        : band.b + 8;
  }
  return { px, py };
}
