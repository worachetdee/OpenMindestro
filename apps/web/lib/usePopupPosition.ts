"use client";
import { useLayoutEffect, useState, type RefObject } from "react";
import { POPUP_EDGE, POPUP_GAP, popupPosition, type PopupAnchor } from "@/lib/popupgeometry";
export function usePopupPosition(
  ref: RefObject<HTMLElement | null>,
  anchor: PopupAnchor,
  align: "left" | "right" = "right",
  side: "bottom" | "top" = "bottom",
  gap = POPUP_GAP,
) {
  const [position, setPosition] = useState<{
    left: number;
    top: number;
  } | null>(null);
  useLayoutEffect(() => {
    const panel = ref.current;
    if (!panel) return;
    const view = window.visualViewport;
    const measure = () => {
      const viewport = {
        left: view?.offsetLeft ?? 0,
        top: view?.offsetTop ?? 0,
        width: view?.width ?? innerWidth,
        height: view?.height ?? innerHeight,
      };
      panel.style.maxWidth = `${Math.max(0, viewport.width - POPUP_EDGE * 2)}px`;
      panel.style.maxHeight = `${Math.max(0, viewport.height - POPUP_EDGE * 2)}px`;
      const next = popupPosition(
        anchor,
        { width: panel.offsetWidth, height: panel.offsetHeight },
        viewport,
        align,
        side,
        gap,
      );
      setPosition((previous) =>
        previous?.left === next.left && previous.top === next.top ? previous : next,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(panel);
    window.addEventListener("resize", measure);
    view?.addEventListener("resize", measure);
    view?.addEventListener("scroll", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      view?.removeEventListener("resize", measure);
      view?.removeEventListener("scroll", measure);
    };
  }, [ref, anchor.left, anchor.right, anchor.top, anchor.bottom, align, side, gap]);
  return position;
}
