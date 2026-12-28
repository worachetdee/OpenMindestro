"use client";
import { useSyncExternalStore } from "react";
export type DuoPosture = "closed" | "closed-land" | "open-land" | "open-port" | "book" | "desk";
export const DUO = {
  fold: 475.5,
  divisionA: 455.5,
  divisionB: 495.5,
  column: 84,
  paneBox: { flat: 375.5, book: 355.5 },
} as const;
const SIZES: Array<[number, number, DuoPosture]> = [
  [466, 678, "closed"],
  [678, 466, "closed-land"],
  [951, 669, "open-land"],
  [669, 951, "open-port"],
];
export function duoFromViewport(w: number, h: number): DuoPosture | null {
  for (const [sw, sh, posture] of SIZES)
    if (Math.abs(w - sw) <= 2 && Math.abs(h - sh) <= 2) return posture;
  return null;
}
function duoAllowed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const q = new URLSearchParams(location.search).get("duo");
    if (q === "1") sessionStorage.setItem("om-duo-preview", "1");
    if (q === "0") sessionStorage.removeItem("om-duo-preview");
    return sessionStorage.getItem("om-duo-preview") === "1";
  } catch {
    return false;
  }
}

let probe: HTMLDivElement | null = null;
function columnSide(): "left" | "right" | "none" {
  try {
    const side = new URLSearchParams(location.search).get("side");
    if (side === "left" || side === "right") sessionStorage.setItem("om-duo-side", side);
    return (sessionStorage.getItem("om-duo-side") as "left" | "right" | null) ?? "right";
  } catch {
    return "right";
  }
}
let posture: DuoPosture | null = null;
const listeners = new Set<() => void>();
function compute(): DuoPosture | null {
  if (!duoAllowed()) return null;
  const root = document.documentElement;
  const base =
    duoFromViewport(window.innerWidth, window.innerHeight) ??
    duoFromViewport(root.clientWidth, root.clientHeight);
  if (!base) return null;
  let half = false;
  try {
    const h = new URLSearchParams(location.search).get("hinge");
    if (h === "half") sessionStorage.setItem("om-duo-hinge", "half");
    if (h === "flat") sessionStorage.removeItem("om-duo-hinge");
    if (sessionStorage.getItem("om-duo-hinge") === "half") half = true;
  } catch {}
  if (half && base === "open-land") return "book";
  if (half && base === "open-port") return "desk";
  return base;
}
let foldTimer: ReturnType<typeof setTimeout> | null = null;
const flat = (p: DuoPosture) => (p === "book" ? "open-land" : p === "desk" ? "open-port" : p);
const sameDisplay = (a: DuoPosture, b: DuoPosture) => a !== b && flat(a) === flat(b);
function publish() {
  const next = compute();
  const root = document.documentElement;
  if (next) root.dataset.duo = next;
  else delete root.dataset.duo;
  const side = next ? columnSide() : "none";
  if (side === "none") delete root.dataset.duoSide;
  else root.dataset.duoSide = side;
  if (next) root.dataset.duoPreview = "1";
  else delete root.dataset.duoPreview;
  if (next !== posture) {
    if (foldTimer !== null) clearTimeout(foldTimer);
    foldTimer = null;
    delete root.dataset.duoFold;
    if (
      posture &&
      next &&
      sameDisplay(posture, next) &&
      !root.hasAttribute("data-keyboard-up") &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      root.dataset.duoFold = "";
      foldTimer = setTimeout(() => {
        foldTimer = null;
        delete root.dataset.duoFold;
      }, 400);
    }
    posture = next;
    listeners.forEach((fn) => fn());
  }
}
let started = false;
export function watchDuo(): () => void {
  if (started || typeof window === "undefined") return () => undefined;
  started = true;
  probe = document.createElement("div");
  probe.setAttribute("aria-hidden", "true");
  probe.style.cssText =
    "position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;" +
    "padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)";
  document.body.appendChild(probe);
  const insetWatch = new ResizeObserver(() => publish());
  insetWatch.observe(probe, { box: "border-box" });
  publish();
  const onResize = () => publish();
  window.addEventListener("resize", onResize);
  window.addEventListener("orientationchange", onResize);
  return () => {
    window.removeEventListener("resize", onResize);
    window.removeEventListener("orientationchange", onResize);
    insetWatch.disconnect();
    probe?.remove();
    probe = null;
    started = false;
  };
}
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};
export function useDuoPosture(): DuoPosture | null {
  return useSyncExternalStore(
    subscribe,
    () => posture,
    () => null,
  );
}
export const isSpread = (p: DuoPosture | null) => p === "open-land" || p === "book";
export function publishDuoBookMind(next: boolean): void {
  const root = document.documentElement;
  if (next) root.dataset.duoMind = "";
  else delete root.dataset.duoMind;
}
