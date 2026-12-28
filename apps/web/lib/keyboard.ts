import { useSyncExternalStore } from "react";
import { EV } from "./events";
export function isComposingKey(event: KeyboardEvent) {
  return event.isComposing || event.keyCode === 229;
}
type InputMetrics = {
  height: number;
  visible: number;
  scale: number;
  editing: boolean;
  baseline: number;
};
export function keyboardGeometry({ height, visible, scale, editing, baseline }: InputMetrics) {
  const closed = { bottom: 0, up: false };
  if (!editing || Math.abs(scale - 1) > 0.02 || height < 1) return closed;
  const gap = Math.round(height - visible);
  const bottom = gap >= 96 && visible >= 64 ? gap : 0;
  return { bottom, up: bottom > 0 || baseline - height >= 120 };
}
const subscribe = (update: () => void) => {
  window.addEventListener(EV.keyboard, update);
  return () => window.removeEventListener(EV.keyboard, update);
};
const isUp = () => document.documentElement.hasAttribute("data-keyboard-up");
export function useKeyboardUp() {
  return useSyncExternalStore(subscribe, isUp, () => false);
}
function field() {
  const el = document.activeElement;
  if (!(el instanceof HTMLElement)) return null;
  if (
    el.isContentEditable ||
    (el instanceof HTMLTextAreaElement && !el.readOnly) ||
    (el instanceof HTMLInputElement &&
      !el.readOnly &&
      !/^(?:button|reset|checkbox|color|file|hidden|image|radio|range|submit)$/i.test(el.type))
  )
    return el;
  return null;
}
function reveal(target: HTMLElement, floor: number) {
  let box = target.getBoundingClientRect();
  if (target.isContentEditable) {
    const selection = window.getSelection();
    if (!selection?.rangeCount || !selection.isCollapsed || !target.contains(selection.focusNode))
      return;
    const range = selection.getRangeAt(0);
    box = range.getBoundingClientRect();
    if (!box.height) {
      const probe = range.cloneRange();
      const { startContainer: node, startOffset: offset } = probe;
      if (node instanceof Text) {
        if (offset) probe.setStart(node, offset - 1);
        else if (node.length) probe.setEnd(node, 1);
      } else {
        const child = node.childNodes[Math.max(0, offset - 1)];
        if (child) probe.selectNode(child);
      }
      const rects = probe.getClientRects();
      const edge = rects[offset ? rects.length - 1 : 0];
      if (edge?.height) box = edge;
      else if (node instanceof Element) box = node.getBoundingClientRect();
      else return;
    }
  }
  for (let node = target.parentElement; node && node !== document.body; node = node.parentElement) {
    if (
      node.scrollHeight <= node.clientHeight ||
      !/^(auto|scroll)$/.test(getComputedStyle(node).overflowY)
    )
      continue;
    const bounds = node.getBoundingClientRect();
    const start = Math.max(0, bounds.top) + 10,
      end = Math.min(bounds.bottom, floor) - 12;
    if (end <= start || box.height > end - start) return;
    const group = target.closest("[data-keyboard-group]")?.getBoundingClientRect();
    if (group && group.height <= end - start) box = group;
    const delta = box.bottom > end ? box.bottom - end : box.top < start ? box.top - start : 0;
    if (Math.abs(delta) >= 1) node.scrollTop += delta;
    return;
  }
}
export function watchKeyboard(): () => void {
  const root = document.documentElement,
    view = window.visualViewport;
  const listeners = new AbortController(),
    { signal } = listeners;
  let shell: HTMLElement | null = null;
  const currentShell = () => {
    if (!shell?.isConnected) shell = document.querySelector<HTMLElement>("[data-app-shell]");
    return shell;
  };
  const layoutHeight = () =>
    Math.min(currentShell()?.offsetHeight || innerHeight, root.clientHeight || innerHeight);
  let width = innerWidth,
    baseline = layoutHeight(),
    last = -1;
  let measureFrame = 0,
    revealFrame = 0,
    settle = 0,
    blurTimer = 0;
  let composing = false,
    restoreRoot = false,
    pendingReveal = false;
  const measure = () => {
    measureFrame = 0;
    const height = layoutHeight();
    if (Math.abs(width - innerWidth) > 2) {
      width = innerWidth;
      baseline = height;
    }
    const target = field();
    const scale = view?.scale ?? 1;
    if (!target && !isUp()) baseline = height;
    const { up, bottom } = keyboardGeometry({
      height,
      baseline,
      visible: view?.height ?? height,
      scale,
      editing: !!target && !document.hidden,
    });
    const short = up && height - bottom < 245;
    if (root.hasAttribute("data-keyboard-short") !== short) {
      root.toggleAttribute("data-keyboard-short", short);
      pendingReveal = true;
    }
    if (last !== bottom || isUp() !== up) {
      const duration = 0;
      root.style.setProperty("--kb-duration", `${duration}ms`);
      root.style.setProperty("--kb", `${bottom}px`);
      root.toggleAttribute("data-keyboard-up", up);
      window.dispatchEvent(new Event(EV.keyboard));
      pendingReveal = true;
      last = bottom;
    }
    if (!pendingReveal || composing || Math.abs(scale - 1) > 0.02) return;
    pendingReveal = false;
    cancelAnimationFrame(revealFrame);
    revealFrame = requestAnimationFrame(() => {
      if (
        restoreRoot &&
        !composing &&
        currentShell() &&
        Math.abs((view?.scale ?? 1) - 1) <= 0.02 &&
        Math.abs(window.scrollY) > 1 &&
        root.scrollHeight <= height + 1
      ) {
        window.scrollTo(0, 0);
        restoreRoot = false;
      }
      if (up && !composing && target && target === field()) reveal(target, height - bottom);
    });
  };
  const schedule = (ensureVisible = true) => {
    pendingReveal ||= ensureVisible;
    if (!measureFrame) measureFrame = requestAnimationFrame(measure);
  };
  const resize = () => {
    schedule();
    clearTimeout(settle);
    settle = window.setTimeout(() => {
      schedule();
    }, 360);
  };
  const focus = () => {
    clearTimeout(blurTimer);
    if (!field()) return;
    restoreRoot = true;
    resize();
  };
  const blur = () => {
    composing = false;
    clearTimeout(blurTimer);
    blurTimer = window.setTimeout(() => {
      if (field()) return;
      restoreRoot = true;
      resize();
    }, 65);
  };
  document.addEventListener("focusin", focus, { signal });
  document.addEventListener("focusout", blur, { signal });
  document.addEventListener(
    "compositionstart",
    () => {
      composing = true;
    },
    { signal },
  );
  document.addEventListener(
    "compositionend",
    () => {
      composing = false;
      schedule();
    },
    { signal },
  );
  document.addEventListener(
    "input",
    () => {
      if (!composing && isUp()) schedule();
    },
    { signal },
  );
  const reset = () => {
    resize();
  };
  document.addEventListener("visibilitychange", reset, { signal });
  window.addEventListener("pageshow", reset, { signal });
  window.addEventListener("orientationchange", reset, { signal });
  window.addEventListener("resize", resize, { signal });
  view?.addEventListener("resize", resize, { signal });
  const pan = () => schedule(restoreRoot);
  view?.addEventListener("scroll", pan, { signal });
  window.addEventListener("scroll", pan, { signal });
  measure();
  return () => {
    listeners.abort();
    cancelAnimationFrame(measureFrame);
    cancelAnimationFrame(revealFrame);
    clearTimeout(blurTimer);
    clearTimeout(settle);
    root.removeAttribute("data-keyboard-up");
    root.removeAttribute("data-keyboard-short");
    root.style.removeProperty("--kb");
    root.style.removeProperty("--kb-duration");
  };
}
