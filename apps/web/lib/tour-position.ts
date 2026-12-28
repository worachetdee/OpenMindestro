import { DUO } from "./duo";
const notes = '[data-mobile-tab="notes"], [data-menu-nav="notes"]';
const mind = '[data-mobile-tab="mind"], [data-menu-nav="mind"]';
const review = "[data-workspace-activity]";
const shortcut = "[data-workspace-spark], [data-mind-sparks-open]";
const anchor = {
  notes: [notes, "[data-side-drawer-toggle]"],
  capture: ["[data-mobile-new]", "[data-notes-tab-new]", "[data-space-new]", "[data-notes-new]", notes],
  review: [review, notes],
  spark: [shortcut, review, notes],
  mind: [mind],
  tasks: ['[data-mobile-tab="tasks"], [data-menu-nav="tasks"]'],
  finish: [],
};
export type TourStep = keyof typeof anchor;
function locate(step: TourStep) {
  for (const query of anchor[step]) {
    for (const el of document.querySelectorAll<HTMLElement>(query)) {
      if (el.closest('[aria-hidden="true"],[inert],[hidden]')) continue;
      const rect = el.getBoundingClientRect();
      if (
        rect.width < 10 ||
        rect.height < 10 ||
        rect.right <= 0 ||
        rect.left >= innerWidth ||
        rect.bottom <= 0 ||
        rect.top >= innerHeight
      )
        continue;
      const style = getComputedStyle(el);
      if (style.visibility === "visible" && Number(style.opacity) > 0.4) return el;
    }
  }
  return null;
}
type Box = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(n, b));
const midX = (r: Box) => (r.left + r.right) / 2;
const midY = (r: Box) => (r.top + r.bottom) / 2;
function pane(safe: Box, target: Box | null) {
  const { left, top, right, bottom } = safe;
  const { divisionA, divisionB, fold } = DUO;
  const posture = document.documentElement.dataset.duo;
  if (posture === "book") {
    if (target && midX(target) > fold) return { left, top, right: divisionA - 12, bottom };
    return { left: divisionB + 12, top, right, bottom };
  }
  if (posture === "desk") {
    if (target && midY(target) < fold && bottom - divisionB > 270)
      return { left, top: divisionB + 12, right, bottom };
    return { left, top, right, bottom: Math.min(bottom, divisionA - 12) };
  }
  return safe;
}
function place(panel: HTMLElement, safe: Box, target: Box | null) {
  const area = pane(safe, target);
  const width = Math.min(384, area.right - area.left);
  panel.style.width = width + "px";
  panel.style.maxHeight = area.bottom - area.top + "px";
  const height = panel.offsetHeight;
  const cx = midX(area) - width / 2,
    cy = midY(area) - height / 2;
  let x = cx,
    y = cy;
  if (target) {
    const t = target,
      gap = 18;
    x = clamp(midX(t) - width / 2, area.left, area.right - width);
    y = clamp(midY(t) - height / 2, area.top, area.bottom - height);
    if (t.right + gap + width <= area.right) x = Math.max(area.left, t.right + gap);
    else if (t.left - gap - width >= area.left) x = Math.min(area.right - width, t.left - gap - width);
    else if (t.bottom + gap + height <= area.bottom) y = Math.max(area.top, t.bottom + gap);
    else if (t.top - gap - height >= area.top) y = Math.min(area.bottom - height, t.top - gap - height);
    else {
      const above = t.top - gap - area.top,
        below = area.bottom - t.bottom - gap;
      const room = Math.max(above, below);
      if (room >= 168) {
        panel.style.maxHeight = room + "px";
        y = below > above ? t.bottom + gap : area.top;
      } else {
        x = cx;
        y = cy;
      }
    }
  }
  panel.style.left = Math.round(x) + "px";
  panel.style.top = Math.round(y) + "px";
}
export function positionTour(
  root: HTMLElement,
  step: TourStep,
  onShortcut: (available: boolean) => void,
) {
  const panel = root.querySelector<HTMLElement>("[data-tour-panel]")!;
  const bounds = root.querySelector<HTMLElement>("[data-tour-safe]")!;
  const veil = root.querySelector<HTMLElement>("[data-tour-veil]")!;
  const ring = root.querySelector<HTMLElement>("[data-tour-highlight]")!;
  let frame = 0;
  let current: HTMLElement | null = null;
  const paint = () => {
    frame = 0;
    const item = locate(step);
    if (step === "spark") onShortcut(!!item?.matches(shortcut));
    if (current !== item) {
      if (current) sizes.unobserve(current);
      if (item) sizes.observe(item);
      current = item;
    }
    const safe = bounds.getBoundingClientRect();
    const rect = item?.getBoundingClientRect();
    const target = rect
      ? {
          top: Math.max(3, Math.floor(rect.top) - 4),
          left: Math.max(3, Math.floor(rect.left) - 4),
          bottom: Math.min(innerHeight - 3, Math.ceil(rect.bottom) + 4),
          right: Math.min(innerWidth - 3, Math.ceil(rect.right) + 4),
        }
      : null;
    ring.hidden = !target;
    if (target) {
      const { left: l, right: r, top: t, bottom: b } = target;
      Object.assign(ring.style, {
        left: l + "px",
        top: t + "px",
        width: r - l + "px",
        height: b - t + "px",
      });
      veil.style.clipPath = `polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,${l}px ${t}px,${l}px ${b}px,${r}px ${b}px,${r}px ${t}px,${l}px ${t}px)`;
    } else veil.style.clipPath = "none";
    place(panel, safe, target);
  };
  const update = () => {
    if (!frame) frame = requestAnimationFrame(paint);
  };
  const sizes = new ResizeObserver(update);
  sizes.observe(bounds);
  sizes.observe(panel);
  const changes = new MutationObserver((records) => {
    if (records.some((record) => !root.contains(record.target))) update();
  });
  changes.observe(document.body, { subtree: true, childList: true });
  changes.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-duo", "data-compact-ui", "data-keyboard-up"],
  });
  window.addEventListener("resize", update);
  document.addEventListener("transitionend", update);
  document.addEventListener("scroll", update, true);
  paint();
  return () => {
    sizes.disconnect();
    changes.disconnect();
    window.removeEventListener("resize", update);
    document.removeEventListener("transitionend", update);
    document.removeEventListener("scroll", update, true);
    cancelAnimationFrame(frame);
  };
}
