"use client";
import { useEffect, useRef, useState, type RefObject } from "react";
import { registerOverlay, topModal, topOverlay, unregisterOverlay } from "@/lib/overlaystack";
import { LAYER, ABOVE_MODAL } from "@/lib/layers";
export function usePopoverDismiss(
  ref: RefObject<HTMLElement | null>,
  onClose: () => void,
  nested: boolean,
) {
  const [level] = useState(() =>
    Math.max(
      nested ? LAYER.nested : LAYER.panel,
      (topModal()?.level ?? 0) + (nested ? 2 * ABOVE_MODAL : ABOVE_MODAL),
    ),
  );
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const panel = ref.current;
    if (!panel) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const layer = registerOverlay(panel, level);
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (event.defaultPrevented && event.target instanceof Node && panel.contains(event.target))
        return;
      if (topOverlay() !== layer) return;
      event.preventDefault();
      close.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      unregisterOverlay(layer);
      window.removeEventListener("keydown", onKey);
      if (
        previous?.isConnected &&
        (panel.contains(document.activeElement) || document.activeElement === document.body)
      )
        previous.focus({ preventScroll: true });
    };
  }, [ref, level]);
  return level;
}
