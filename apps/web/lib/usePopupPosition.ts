"use client";
import { useCallback, useLayoutEffect, useState, type RefObject } from "react";
import {
  POPUP_EDGE,
  POPUP_GAP,
  popupPosition,
  type PopupAlignment,
  type PopupTarget,
} from "@/lib/popupgeometry";
export function usePopupPosition(
  ref: RefObject<HTMLElement | null>,
  target: PopupTarget,
  align: PopupAlignment = "right",
  side: "bottom" | "top" = "bottom",
  gap = POPUP_GAP,
  keepFieldVisible = false,
) {
  const [position, setPosition] = useState<{
    left: number;
    top: number;
  } | null>(null);
  const measure = useCallback(() => {
    const panel = ref.current;
    if (!panel) return;
    const view = window.visualViewport;
    const anchor = target instanceof Element ? target.getBoundingClientRect() : target;
    const viewport = {
      left: view?.offsetLeft ?? 0,
      top: view?.offsetTop ?? 0,
      width: view?.width ?? innerWidth,
      height: view?.height ?? innerHeight,
    };
    panel.style.maxWidth = `${Math.max(0, viewport.width - POPUP_EDGE * 2)}px`;
    let height = viewport.height - POPUP_EDGE * 2;
    let placement = side;
    if (keepFieldVisible && anchor.top !== undefined) {
      const below = viewport.top + viewport.height - POPUP_EDGE - anchor.bottom - gap;
      const above = anchor.top - gap - viewport.top - POPUP_EDGE;
      placement = below < panel.scrollHeight && above > below ? "top" : "bottom";
      height = Math.min(height, placement === "top" ? above : below);
    }
    const limit = `${Math.max(0, height)}px`;
    panel.style.maxHeight = keepFieldVisible ? `min(16rem, ${limit})` : limit;
    const next = popupPosition(
      anchor,
      { width: panel.offsetWidth, height: panel.offsetHeight },
      viewport,
      align,
      placement,
      gap,
    );
    setPosition((previous) =>
      previous?.left === next.left && previous.top === next.top ? previous : next,
    );
  }, [ref, target, align, side, gap, keepFieldVisible]);
  // React can replace the rows after the panel opens. Clamp that commit before
  // paint as well as observing later font, scroll and viewport changes.
  useLayoutEffect(() => {
    measure();
  });
  useLayoutEffect(() => {
    const panel = ref.current;
    if (!panel) return;
    const view = window.visualViewport;
    const observer = new ResizeObserver(measure);
    observer.observe(panel);
    if (target instanceof Element) {
      observer.observe(target);
      document.addEventListener("scroll", measure, true);
    }
    window.addEventListener("resize", measure);
    view?.addEventListener("resize", measure);
    view?.addEventListener("scroll", measure);
    return () => {
      observer.disconnect();
      document.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
      view?.removeEventListener("resize", measure);
      view?.removeEventListener("scroll", measure);
    };
  }, [ref, target, measure]);
  return position;
}
