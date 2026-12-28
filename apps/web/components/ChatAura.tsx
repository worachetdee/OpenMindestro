"use client";
import { useEffect, useRef, type RefObject } from "react";
import { PHYS, bobX, bobY, drawNode } from "@/lib/mapdraw";
import { hashPhase } from "@/lib/pixel";
import { readMapPalette } from "@/lib/theme";
const COUNT = 26;
const PHANTOM_EVERY = 7;
const REACH = 260;
const SPEED_MIN = 5;
const SPEED_MAX = 11;
const BASE_ALPHA = 0.26;
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
interface AuraNode {
  angle: number;
  offset: number;
  bornAt: number;
  speed: number;
  r: number;
  cell: number;
  phase: number;
  twinkle: number;
  phantom: boolean;
}
export function ChatAura({
  anchor,
  faded,
  instant = false,
}: {
  anchor: RefObject<HTMLElement | null>;
  faded: boolean;
  instant?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const fadedRef = useRef(faded);
  fadedRef.current = faded;
  useEffect(() => {
    if (faded) return;
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let pal = readMapPalette();
    const themeWatch = new MutationObserver(() => {
      pal = readMapPalette();
      once();
    });
    themeWatch.observe(document.documentElement, { attributes: true });
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const once = () => {
      if (still && running) raf = requestAnimationFrame(draw);
    };
    const rand = mulberry32(0xa17a);
    const birth = (i: number, first: boolean): AuraNode => ({
      angle: rand() * Math.PI * 2,
      offset: first ? rand() * REACH : 0,
      bornAt: performance.now(),
      speed: SPEED_MIN + rand() * (SPEED_MAX - SPEED_MIN),
      r: rand() < 0.25 ? 2 : 1,
      cell: 2 + Math.round(rand()),
      phase: hashPhase(`aura-${i}-${Math.floor(rand() * 1e6)}`),
      twinkle: 0.4 + rand() * 0.7,
      phantom: i % PHANTOM_EVERY === PHANTOM_EVERY - 1,
    });
    const nodes = Array.from({ length: COUNT }, (_, i) => birth(i, true));
    const edgePoint = (a: DOMRect, rect: DOMRect, angle: number) => {
      const cx = a.left + a.width / 2 - rect.left;
      const cy = a.top + a.height / 2 - rect.top;
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      const sx = a.width / 2 / Math.max(Math.abs(dx), 1e-6);
      const sy = a.height / 2 / Math.max(Math.abs(dy), 1e-6);
      const s = Math.min(sx, sy);
      return { x: cx + dx * s, y: cy + dy * s, dx, dy };
    };
    let raf = 0;
    let running = true;
    const draw = (now: number) => {
      if (!running || fadedRef.current) return;
      if (!still) raf = requestAnimationFrame(draw);
      const rect = canvas.getBoundingClientRect();
      const a = anchor.current?.getBoundingClientRect();
      if (!a) return;
      const dpr = window.devicePixelRatio || 1;
      const w = Math.round(rect.width * dpr);
      const h = Math.round(rect.height * dpr);
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, rect.width, rect.height);
      const t = now / 1000;
      for (let i = 0; i < nodes.length; i++) {
        let n = nodes[i]!;
        const travelled = still ? n.offset : n.offset + ((now - n.bornAt) / 1000) * n.speed;
        if (travelled > REACH) {
          n = nodes[i] = birth(i, false);
          continue;
        }
        const p = travelled / REACH;
        const e = edgePoint(a, rect, n.angle);
        const x = e.x + e.dx * travelled + bobX(t, n.phase, PHYS.bob.amp);
        const y = e.y + e.dy * travelled + bobY(t, n.phase, PHYS.bob.amp);
        const g = still ? 0.8 : 0.5 + 0.5 * Math.sin(t * n.twinkle + n.phase * 2);
        const alpha = BASE_ALPHA * Math.min(1, p * 7) * Math.pow(1 - p, 1.3) * (0.45 + 0.55 * g * g);
        if (alpha <= 0.004) continue;
        drawNode(ctx, {
          x,
          y,
          r: n.r,
          cell: n.cell,
          color: pal.node,
          alpha,
          phantom: n.phantom ? { radius: 4 + n.r * 2, dots: 8, color: pal.ink2, t } : null,
        });
      }
      ctx.globalAlpha = 1;
    };
    raf = requestAnimationFrame(draw);
    return () => {
      running = false;
      cancelAnimationFrame(raf);
      themeWatch.disconnect();
    };
  }, [anchor, faded]);
  return (
    <canvas
      ref={ref}
      aria-hidden
      data-chat-aura
      className={`pointer-events-none absolute inset-0 -z-10 h-full w-full ease-out motion-reduce:transition-none ${instant ? "transition-none" : "transition-opacity duration-300"} ${faded ? "opacity-0" : "opacity-100"}`}
    />
  );
}
