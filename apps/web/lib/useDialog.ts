"use client";
import { useLayoutEffect, useRef, type RefObject } from "react";
import {
  dialogOwnsTarget,
  registerOverlay,
  topModal,
  topOverlay,
  unregisterOverlay,
} from "@/lib/overlaystack";
import { LAYER } from "@/lib/layers";
const focusable =
  'button, input, textarea, select, a[href], summary, [contenteditable="true"], [tabindex]';
const multipart =
  'input:is([type="date"],[type="datetime-local"],[type="time"],[type="month"],[type="week"])';
function dialogStops(panel: HTMLElement) {
  const items = [...panel.querySelectorAll<HTMLElement>(focusable)].filter(
    (node) =>
      (node.tabIndex >= 0 || (!node.hasAttribute("tabindex") && node.isContentEditable)) &&
      !node.matches(":disabled") &&
      !node.closest('[inert], [aria-hidden="true"]') &&
      node.getClientRects().length &&
      getComputedStyle(node).visibility === "visible",
  );
  const groups = new Map<string, HTMLInputElement>();
  for (const node of items) {
    if (!(node instanceof HTMLInputElement) || node.type !== "radio" || !node.name) continue;
    if (node.checked || !groups.has(node.name)) groups.set(node.name, node);
  }
  return items.filter(
    (node) =>
      !(node instanceof HTMLInputElement) ||
      node.type !== "radio" ||
      !node.name ||
      groups.get(node.name) === node,
  );
}
let locks = 0;
let previousOverflow = "";
export function useDialog(
  ref: RefObject<HTMLElement | null>,
  onClose: () => void,
  {
    level = LAYER.dialog,
    enabled = true,
    dismissible = true,
  }: {
    level?: number;
    enabled?: boolean;
    dismissible?: boolean;
  } = {},
) {
  const latest = useRef({ onClose, dismissible });
  latest.current = { onClose, dismissible };
  const wasEnabled = useRef(false);
  const opener = useRef<HTMLElement | null>(null);
  if (enabled && !wasEnabled.current && typeof document !== "undefined")
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  wasEnabled.current = enabled;
  useLayoutEffect(() => {
    const panel = ref.current;
    if (!enabled || !panel) return;
    const previous = opener.current;
    const layer = registerOverlay(panel, level, true);
    if (locks++ === 0) {
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    const focusInside = () => {
      const initial = panel.querySelector<HTMLElement>("[data-dialog-initial-focus]");
      (initial ?? panel).focus({ preventScroll: true });
    };
    if (topModal() === layer && !panel.contains(document.activeElement)) focusInside();
    const onFocus = (event: FocusEvent) => {
      if (topModal() === layer && !dialogOwnsTarget(layer, event.target as Node)) focusInside();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || topOverlay() !== layer) return;
      if (event.key === "Escape") {
        if (event.isComposing || event.keyCode === 229) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (latest.current.dismissible) latest.current.onClose();
      } else if (
        event.key === "Tab" &&
        !event.metaKey &&
        !event.altKey &&
        !event.ctrlKey &&
        !event.isComposing &&
        event.keyCode !== 229
      ) {
        const items = dialogStops(panel);
        const current = document.activeElement as HTMLElement | null;
        const index = current ? items.indexOf(current) : -1;
        const next = index < 0 ? (event.shiftKey ? -1 : 0) : index + (event.shiftKey ? -1 : 1);
        if (current?.matches(multipart) && next >= 0 && next < items.length) return;
        event.preventDefault();
        const target = items.at(next) ?? items[0];
        if (target) target.focus();
        else panel.focus({ preventScroll: true });
      }
    };
    document.addEventListener("focusin", onFocus);
    window.addEventListener("keydown", onKey);
    return () => {
      const ownedFocus =
        topModal() === layer &&
        (dialogOwnsTarget(layer, document.activeElement) || document.activeElement === document.body);
      unregisterOverlay(layer);
      document.removeEventListener("focusin", onFocus);
      window.removeEventListener("keydown", onKey);
      if (--locks === 0) document.body.style.overflow = previousOverflow;
      if (ownedFocus && previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [ref, level, enabled]);
}
