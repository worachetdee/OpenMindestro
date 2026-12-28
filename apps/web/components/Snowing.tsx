"use client";
import { useEffect, useRef } from "react";
import {
  brush,
  drop,
  fall,
  flake,
  GRAIN,
  powder,
  type Bank,
  type Flake,
  type Point,
  type Powder,
  type Spill,
} from "@/lib/snow";
import { snowScene } from "@/lib/snow-scene";
function paintBank(ctx: CanvasRenderingContext2D, bank: Bank, dark: boolean) {
  ctx.globalAlpha = dark ? 0.78 : 0.85;
  for (let i = 0; i < bank.depth.length; i++) {
    const n = bank.depth[i]!;
    if (!n) continue;
    const x = bank.x + i * GRAIN,
      top = bank.y - n;
    ctx.fillStyle = dark ? "#abbdd2" : "#91abc4";
    ctx.fillRect(x, top - 1, GRAIN, n + 1);
    ctx.fillStyle = dark ? "#edf5ff" : "#fff";
    ctx.fillRect(x, top, GRAIN, Math.max(1, n - 1));
  }
}
function animate(home: HTMLDivElement) {
  const canvas = document.createElement("canvas");
  canvas.dataset.snowing = "";
  canvas.ariaHidden = "true";
  canvas.className = "pointer-events-none absolute inset-0 -z-10 h-full w-full print:hidden";
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const front = document.createElement("canvas");
  front.dataset.snowPowder = "";
  front.ariaHidden = "true";
  front.className = "pointer-events-none fixed inset-0 z-cursor h-full w-full print:hidden";
  const top = front.getContext("2d");
  let w = 0,
    h = 0,
    scale = 1,
    frame = 0,
    last = 0,
    time = 0,
    measured = 0,
    movingUntil = 0;
  let dirty = true,
    resized = true,
    overlay = false,
    dragging = false,
    carried: Bank | undefined;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const flakes: Flake[] = [];
  const loose: Powder[] = [];
  const maxLoose = 340;
  const request = () => {
    if (!frame && !document.hidden) frame = requestAnimationFrame(draw);
  };
  function invalidate(moving = false) {
    dirty = true;
    if (moving && !motion.matches) movingUntil = performance.now() + 420;
    request();
  }
  const scene = snowScene(home, canvas, invalidate);
  let graph: ReturnType<typeof scene.measure>["graph"] = null;
  const resize = new ResizeObserver(() => {
    resized = true;
    invalidate();
  });
  resize.observe(home);
  const colors = new MutationObserver(() => invalidate());
  colors.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme", "data-dim", "data-palette", "data-duo"],
  });
  const spill: Spill = (bank, x, n, impulse) => {
    if (loose.length < maxLoose && x >= 0 && x < w) loose.push(powder(x, bank.y, n, impulse, bank));
  };
  let previous:
    | (Point & {
        id: number;
        time: number;
      })
    | null = null;
  function sweep(event: PointerEvent) {
    if (!event.isPrimary) return;
    const point = { x: event.clientX, y: event.clientY, id: event.pointerId, time: event.timeStamp };
    const start =
      event.type === "pointermove" &&
      previous &&
      previous.id === point.id &&
      point.time - previous.time < 140
        ? previous
        : point;
    const radius = event.pointerType === "touch" ? 34 : 24;
    const impulse = (95 * (point.x - start.x)) / Math.max(12, point.time - start.time);
    if (
      brush(scene.banks, start, point, radius, motion.matches ? undefined : spill, impulse) ||
      dragging
    )
      request();
    previous = point;
  }
  const reset = () => {
    previous = null;
  };
  const resume = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
    measured = 0;
    if (motion.matches) loose.length = 0;
    reset();
    invalidate();
  };
  const events = new AbortController();
  const passive = { passive: true, signal: events.signal };
  window.addEventListener("pointermove", sweep, passive);
  window.addEventListener("pointerdown", sweep, passive);
  window.addEventListener("pointercancel", reset, passive);
  window.addEventListener("pointerup", reset, passive);
  document.addEventListener("pointerleave", reset, passive);
  document.addEventListener("scroll", () => invalidate(true), { ...passive, capture: true });
  document.addEventListener("transitionrun", () => invalidate(true), passive);
  document.addEventListener("transitionend", () => invalidate(), passive);
  document.addEventListener("visibilitychange", resume, passive);
  motion.addEventListener("change", resume, passive);
  function draw(now: number) {
    frame = 0;
    if (document.hidden || !ctx) return;
    if (!motion.matches) request();
    if (!dirty && !motion.matches && now - last < 32) return;
    const dt = motion.matches || !last ? 0 : Math.min((now - last) / 1000, 0.08);
    last = now;
    time += dt;
    if (resized) {
      resized = false;
      const oldW = w,
        oldH = h;
      w = home.clientWidth;
      h = home.clientHeight;
      scale = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      if (oldW && oldH)
        for (const p of flakes) {
          p.x *= w / oldW;
          p.y *= h / oldH;
        }
      const count = Math.min(300, Math.max(45, Math.round((w * h) / 5600)));
      if (flakes.length > count) flakes.length = count;
      while (flakes.length < count) flakes.push(flake(w, h, true));
    }
    if (!w || !h) return;
    if (dirty || dragging || movingUntil > now || now - measured > 420) {
      const sceneNow = scene.measure(
        w,
        h,
        measured ? (now - measured) / 1000 : 0,
        motion.matches ? undefined : spill,
      );
      if (overlay !== sceneNow.overlay) loose.length = 0;
      ({ overlay, dragging, carried, graph } = sceneNow);
      measured = now;
      dirty = false;
    }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const dark = document.documentElement.dataset.theme === "dark";
    ctx.fillStyle = dark ? "#f5f8ff" : "#57718b";
    for (let i = 0; i < flakes.length; i++) {
      const p = flakes[i]!;
      if (dt && fall(p, dt, time, w, h, scene.banks)) {
        flakes[i] = flake(w, h);
        continue;
      }
      const x = Math.round(p.x),
        y = Math.round(p.y);
      const size = p.radius < 1.05 ? 1 : 2;
      ctx.globalAlpha = (dark ? 0.31 : 0.19) * p.radius;
      if (p.radius > 1.6) {
        ctx.fillRect(x - 1, y, 4, 2);
        ctx.fillRect(x, y - 1, 2, 1);
        ctx.fillRect(x, y + 2, 2, 1);
      } else ctx.fillRect(x, y, size, size);
    }
    let dust = ctx;
    if (top && !overlay && (loose.length || carried)) {
      if (!front.isConnected) document.body.appendChild(front);
      if (front.width !== canvas.width) front.width = canvas.width;
      if (front.height !== canvas.height) front.height = canvas.height;
      top.setTransform(scale, 0, 0, scale, 0, 0);
      top.clearRect(0, 0, w, h);
      dust = top;
    } else if (front.isConnected) {
      front.remove();
      front.width = front.height = 1;
    }
    dust.fillStyle = dark ? "#edf5ff" : "#88a5be";
    dust.globalAlpha = 0.84;
    for (let i = loose.length - 1; i >= 0; i--) {
      const p = loose[i]!;
      if (dt && drop(p, dt, w, h, scene.banks)) {
        loose[i] = loose.at(-1)!;
        loose.pop();
        continue;
      }
      const size = Math.min(4, 1 + p.amount);
      dust.fillRect(Math.round(p.x) - 1, Math.round(p.y), size, size);
    }
    if (graph && graph.bottom > graph.top) {
      ctx.clearRect(0, graph.top, w, graph.bottom - graph.top);
      if (dust !== ctx) dust.clearRect(0, graph.top, w, graph.bottom - graph.top);
    }
    for (const bank of scene.banks) paintBank(bank === carried ? dust : ctx, bank, dark);
  }
  request();
  return () => {
    events.abort();
    resize.disconnect();
    colors.disconnect();
    scene.destroy();
    front.remove();
    cancelAnimationFrame(frame);
  };
}
export function Snowing() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current) return animate(ref.current);
  }, []);
  return <div ref={ref} aria-hidden className="absolute inset-0" />;
}
