"use client";
import { useEffect, useRef, useState, type RefObject } from "react";
import { registerOverlay, topModal, topOverlay, unregisterOverlay } from "@/lib/overlaystack";
import { LAYER, ABOVE_MODAL } from "@/lib/layers";
import { isComposingKey } from "@/lib/keyboard";
export function usePopoverDismiss(
  ref: RefObject<HTMLElement | null>,
  onClose: () => void,
  nested: boolean,
  suggestionFor?: HTMLElement | null,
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
      if (event.key !== "Escape" || isComposingKey(event)) return;
      if (
        event.defaultPrevented &&
        event.target instanceof Node &&
        (panel.contains(event.target) || suggestionFor?.contains(event.target))
      )
        return;
      if (topOverlay() !== layer) return;
      event.preventDefault();
      close.current();
    };
    // Suggestions keep the field editable. A full-screen catcher would block
    // the caret, selection, clear button and the first click on the next field.
    const outside = (event: Event) => {
      const target = event.target;
      if (
        target instanceof Node &&
        topOverlay() === layer &&
        !panel.contains(target) &&
        !suggestionFor?.contains(target)
      )
        close.current();
    };
    if (suggestionFor) {
      document.addEventListener("pointerdown", outside, true);
      document.addEventListener("focusin", outside, true);
    }
    window.addEventListener("keydown", onKey);
    return () => {
      unregisterOverlay(layer);
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside, true);
      if (
        !suggestionFor &&
        previous?.isConnected &&
        (panel.contains(document.activeElement) || document.activeElement === document.body)
      )
        previous.focus({ preventScroll: true });
    };
  }, [ref, level, suggestionFor]);
  return level;
}
