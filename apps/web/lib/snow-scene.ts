import { dislodge, GRAIN, shelter, snowBank, type Bank, type Spill } from "./snow";
const mindTab = '[data-mindspace="tab"]';
const ledges = [
  '[data-side-drawer]:not([data-side-drawer="hidden"])',
  '[data-mind-pane]:not([data-mind-pane="hidden"])',
  '[data-right-drawer-shown="true"]',
  '[data-drawer-entry][role="dialog"]',
  mindTab + " [data-space-top-controls]",
  mindTab + " [data-space-mode-controls]",
  mindTab + " [data-space-controls]",
  "[data-note-card]",
  "[data-project-card]",
  "[data-folder-card]",
  "[data-column-scroll] [data-tasks-card]",
  '[data-compact-navigation="bar"]',
  "[data-draft-greet]",
  "[data-chat-view] [data-chat-input]",
].join(",");
const ghost = "[data-tasks-drag-ghost][data-snow-source]";
const relevant = [ledges, ghost, mindTab, "[data-tasks-card]", ".scrim", '[aria-modal="true"]'].join(
  ",",
);
const scrollArea = "[data-column-scroll],[data-notes-scroll],[data-tasks-list]";
function solidSurface(node: Element) {
  const style = getComputedStyle(node);
  if (style.visibility !== "visible" || Number(style.opacity) < 0.8) return false;
  const color = style.backgroundColor;
  if (!color || color === "transparent") return false;
  const alpha = color.match(/(?:\/|^rgba\([^)]*,)\s*([.\d]+)(%)?\)$/);
  return !alpha || Number(alpha[1]) >= (alpha[2] ? 80 : 0.8);
}
function frontVeil() {
  let veil: HTMLElement | null = null,
    highest = -1;
  for (const candidate of document.querySelectorAll<HTMLElement>(".scrim")) {
    if (!candidate.getClientRects().length) continue;
    const z =
      Number.parseInt(getComputedStyle(candidate).zIndex) ||
      Number.parseInt(getComputedStyle(candidate.parentElement!).zIndex) ||
      0;
    if (z >= highest) {
      highest = z;
      veil = candidate;
    }
  }
  return veil;
}
export function snowScene(
  home: HTMLElement,
  canvas: HTMLCanvasElement,
  invalidate: (moving?: boolean) => void,
) {
  const watched = new Set<Element>();
  const visible = new Set<Element>();
  const memory = new WeakMap<Element, Bank>();
  const banks: Bank[] = [];
  let skyline = new Float32Array(0);
  let floor: Bank | undefined;
  let previous = new Set<Bank>();
  let discover = true,
    veil: HTMLElement | null = null,
    mind: HTMLElement | null = null;
  let drag: HTMLElement | null = null;
  let carried:
    | {
        id: string;
        bank: Bank;
      }
    | undefined;
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting && watched.has(entry.target)) {
          visible.add(entry.target);
          size.observe(entry.target);
        } else {
          visible.delete(entry.target);
          size.unobserve(entry.target);
        }
      }
      invalidate();
    },
    { threshold: [0, 0.01, 1] },
  );
  const size = new ResizeObserver(() => invalidate(true));
  const mutations = new MutationObserver((changes) => {
    if (
      !changes.some(
        (change) =>
          change.type === "attributes" ||
          [...change.addedNodes, ...change.removedNodes].some(
            (node) =>
              node instanceof Element && (node.matches(relevant) || node.querySelector(relevant)),
          ),
      )
    )
      return;
    discover = true;
    invalidate(true);
  });
  mutations.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: [
      "data-side-drawer",
      "data-mind-pane",
      "data-right-drawer-shown",
      "hidden",
      "data-tasks-drag-ghost",
    ],
  });
  function discoverNodes() {
    discover = false;
    veil = frontVeil();
    mind = veil ? null : document.querySelector<HTMLElement>(mindTab);
    const root = veil ?? mind?.parentElement ?? home;
    if (canvas.parentElement !== root) {
      canvas.style.zIndex = mind ? "3" : "";
      canvas.style.position = mind ? "fixed" : "";
      root.appendChild(canvas);
    }
    drag = document.querySelector<HTMLElement>(ghost);
    for (const node of watched) {
      if (node.isConnected && node.matches(ledges)) continue;
      observer.unobserve(node);
      size.unobserve(node);
      watched.delete(node);
      visible.delete(node);
    }
    for (const node of document.querySelectorAll(ledges)) {
      if (watched.has(node)) continue;
      watched.add(node);
      observer.observe(node);
    }
    if (drag && !carried) {
      const id = drag.dataset.snowSource!;
      const source = document.querySelector(
        '[data-tasks-card][data-note-anchor="' + CSS.escape(id) + '"]',
      );
      const bank = source && memory.get(source);
      if (bank) {
        carried = { id, bank };
        memory.set(drag, bank);
      }
    } else if (!drag && carried) {
      const card = document.querySelector(
        '[data-tasks-card][data-note-anchor="' + CSS.escape(carried.id) + '"]',
      );
      if (card) memory.set(card, carried.bank);
      carried = undefined;
    }
  }
  function measure(w: number, h: number, dt: number, spill?: Spill) {
    if (discover) discoverNodes();
    banks.length = 0;
    const clips = new Map<Element, DOMRect>();
    const covers: Array<{
      x: number;
      right: number;
      y: number;
    }> = [];
    function ledge(node: Element) {
      if (banks.length >= 80) return;
      const face = node === drag ? (node.firstElementChild ?? node) : node;
      if ((mind?.contains(face) && face.closest("[inert]")) || !solidSurface(face)) return;
      const rect = face.getBoundingClientRect();
      if (
        rect.width < 38 ||
        rect.height < 20 ||
        rect.bottom <= 0 ||
        rect.top > h ||
        rect.right <= 0 ||
        rect.left >= w
      )
        return;
      const clip = node.closest(scrollArea);
      let top = 0;
      if (clip) {
        let area = clips.get(clip);
        if (!area) {
          area = clip.getBoundingClientRect();
          clips.set(clip, area);
        }
        if (
          rect.bottom <= area.top ||
          rect.top >= area.bottom ||
          rect.right <= area.left ||
          rect.left >= area.right
        )
          return;
        top = area.top;
      }
      if (rect.top < top - 0.5 || rect.top < 6) {
        covers.push({ x: Math.round(rect.left), right: Math.round(rect.right), y: Math.round(top) });
        return;
      }
      const edge = Math.min(14, Math.round(rect.width * 0.1));
      const x = Math.round(rect.left + edge),
        y = Math.round(rect.top),
        width = Math.round(rect.width - edge * 2);
      const old = memory.get(node);
      const step = node === drag ? Math.min(dt, 0.08) : dt;
      if (old && previous.has(old) && spill && step > 0 && step < 0.25)
        dislodge(old, x, y, width, step, spill);
      const bank = snowBank(x, y, width, old);
      memory.set(node, bank);
      banks.push(bank);
    }
    if (veil) {
      const dialog = veil.querySelector('[aria-modal="true"]') ?? veil.nextElementSibling;
      if (dialog && dialog !== canvas) ledge(dialog);
    } else {
      if (drag) ledge(drag);
      for (const node of visible) {
        if (carried && node.getAttribute("data-note-anchor") === carried.id) continue;
        ledge(node);
      }
    }
    floor = snowBank(0, h, Math.ceil(w / GRAIN) * GRAIN, floor, true);
    banks.push(floor);
    if (skyline.length !== w) skyline = new Float32Array(w);
    previous = new Set(banks);
    shelter(banks, skyline, covers);
    const graph = mind
      ? {
          top: mind.querySelector("[data-space-header-row]")?.getBoundingClientRect().bottom ?? 0,
          bottom: mind.querySelector("[data-space-floor]")?.getBoundingClientRect().top ?? h,
        }
      : null;
    return { overlay: !!veil, dragging: !!drag, carried: !veil ? carried?.bank : undefined, graph };
  }
  return {
    banks,
    measure,
    destroy() {
      observer.disconnect();
      mutations.disconnect();
      size.disconnect();
      canvas.remove();
    },
  };
}
