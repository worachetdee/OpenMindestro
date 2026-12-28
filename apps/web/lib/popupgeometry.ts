export const POPUP_EDGE = 8;
export const POPUP_GAP = 8;
export interface PopupAnchor {
  left: number;
  right: number;
  bottom: number;
  top?: number;
}
export function popupPosition(
  anchor: PopupAnchor,
  size: {
    width: number;
    height: number;
  },
  viewport: {
    left: number;
    top: number;
    width: number;
    height: number;
  },
  align: "left" | "right",
  side: "bottom" | "top",
  gap = POPUP_GAP,
) {
  const lowX = viewport.left + POPUP_EDGE;
  const lowY = viewport.top + POPUP_EDGE;
  return {
    left: Math.min(
      Math.max(lowX, align === "right" ? anchor.right - size.width : anchor.left),
      Math.max(lowX, viewport.left + viewport.width - size.width - POPUP_EDGE),
    ),
    top: Math.min(
      Math.max(
        lowY,
        side === "top" ? (anchor.top ?? anchor.bottom) - size.height - gap : anchor.bottom + gap,
      ),
      Math.max(lowY, viewport.top + viewport.height - size.height - POPUP_EDGE),
    ),
  };
}
