"use client";
import { useEffect, useRef } from "react";
import { PHYS, bobX, bobY, drawNode } from "@/lib/mapdraw";
import { hashPhase } from "@/lib/pixel";
import { readMapPalette } from "@/lib/theme";
const FORMS: {
  r: number;
  cell: number;
  phantom?: boolean;
}[] = [
  { r: 4, cell: 5 },
  { r: 2, cell: 8 },
  { r: 5, cell: 3 },
  { r: 1, cell: 11 },
  { r: 3, cell: 6 },
  { r: 4, cell: 5, phantom: true },
];
const FORM_MS = 1100;
const COUNT = 12;
const SHAPE_MS = 2400;
const EASE = 0.045;
const TAU = Math.PI * 2;
type Shape = (i: number) => {
  x: number;
  y: number;
};
const SHAPES: Shape[] = [
  (i) => ({
    x: 0.5 + 0.38 * Math.cos((i / COUNT) * TAU),
    y: 0.5 + 0.38 * Math.sin((i / COUNT) * TAU),
  }),
  (i) => ({
    x: 0.12 + 0.76 * ((i % (COUNT / 2)) / (COUNT / 2 - 1)),
    y: i < COUNT / 2 ? 0.36 : 0.64,
  }),
  (i) => {
    const p = i / (COUNT - 1);
    const a = p * TAU * 1.6;
    const r = 0.08 + 0.34 * (1 - p);
    return { x: 0.5 + r * Math.cos(a), y: 0.5 + r * Math.sin(a) };
  },
  (i) => ({
    x: 0.1 + 0.8 * (i / (COUNT - 1)),
    y: 0.5 + 0.22 * Math.sin((i / (COUNT - 1)) * TAU * 1.25),
  }),
  (i) => ({
    x: 0.15 + 0.7 * (0.5 + 0.5 * Math.sin(hashPhase(`musing-x-${i}`) * 5)),
    y: 0.15 + 0.7 * (0.5 + 0.5 * Math.sin(hashPhase(`musing-y-${i}`) * 7)),
  }),
  (i) => ({
    x: i % 2 === 0 ? 0.3 : 0.7,
    y: 0.14 + 0.72 * (Math.floor(i / 2) / (COUNT / 2 - 1)),
  }),
];
export function Musing({
  size = 96,
  variant = "node",
  hue,
  className = "",
}: {
  size?: number;

  variant?: "node" | "corpus";

  hue?: string;

  className?: string;
} = {}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let pal = readMapPalette();
    let bodyInk = pal.node;
    if (hue) {
      const varMatch = /^var\((--[^)]+)\)$/.exec(hue.trim());
      const resolved = varMatch?.[1]
        ? getComputedStyle(document.documentElement).getPropertyValue(varMatch[1]).trim()
        : hue;
      if (resolved) bodyInk = resolved;
    }
    const themeWatch = new MutationObserver(() => {
      pal = readMapPalette();
      once();
    });
    themeWatch.observe(document.documentElement, { attributes: true });
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    const begin = (fn: (now: number) => void) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, size, size);
      fn(performance.now());
    };
    let running = true;
    let raf = 0;
    let stillPaint: ((now: number) => void) | null = null;
    const once = () => {
      if (!still || !running || !stillPaint) return;
      const fn = stillPaint;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => begin(fn));
    };
    if (variant === "node") {
      const k = Math.min(1, size / 96);
      const phase = hashPhase("musing-one");
      const paint = (now: number) => {
        const t = now / 1000;
        const idx = Math.floor(now / FORM_MS) % FORMS.length;
        const form = FORMS[idx]!;
        const cell = Math.max(1, Math.round(form.cell * k));
        const p = (now % FORM_MS) / FORM_MS;
        const s = still ? 1 : 0.5 + 0.5 * Math.sin(Math.PI * p);
        const x = size / 2 + (still ? 0 : bobX(t, phase, PHYS.bob.amp * k));
        const y = size / 2 + (still ? 0 : bobY(t, phase, PHYS.bob.amp * k));
        drawNode(ctx, {
          x,
          y,
          r: Math.max(1, Math.round(form.r * s)),
          cell,
          color: bodyInk,
          alpha: 0.55 + 0.45 * s,
          phantom: form.phantom
            ? { radius: (8 + 14 * s) * k, dots: 8, color: pal.ink2, t, cell }
            : null,
        });
      };
      const frame = (now: number) => {
        if (!running) return;
        raf = requestAnimationFrame(frame);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, size, size);
        paint(now);
      };
      if (still) {
        stillPaint = paint;
        begin(paint);
      } else raf = requestAnimationFrame(frame);
    } else {
      const nodes = Array.from({ length: COUNT }, (_, i) => {
        const p = SHAPES[0]!(i);
        return {
          x: p.x,
          y: p.y,
          phase: hashPhase(`musing-${i}`),
          r: i % 5 === 0 ? 2 : 1,
          cell: 2 + (i % 2),
          phantom: i === COUNT - 1,
        };
      });
      let shapeAt = 0;
      let shapeSince = performance.now();
      const paint = (now: number) => {
        const t = now / 1000;
        for (const n of nodes) {
          drawNode(ctx, {
            x: n.x * size + (still ? 0 : bobX(t, n.phase, PHYS.bob.amp)),
            y: n.y * size + (still ? 0 : bobY(t, n.phase, PHYS.bob.amp)),
            r: n.r,
            cell: n.cell,
            color: bodyInk,
            alpha: 0.9,
            phantom: n.phantom ? { radius: 5, dots: 8, color: pal.ink2, t } : null,
          });
        }
      };
      const frame = (now: number) => {
        if (!running) return;
        raf = requestAnimationFrame(frame);
        if (now - shapeSince > SHAPE_MS) {
          shapeAt = (shapeAt + 1) % SHAPES.length;
          shapeSince = now;
        }
        const target = SHAPES[shapeAt]!;
        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i]!;
          const to = target(i);
          n.x += (to.x - n.x) * EASE;
          n.y += (to.y - n.y) * EASE;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, size, size);
        paint(now);
      };
      if (still) {
        stillPaint = paint;
        begin(paint);
      } else raf = requestAnimationFrame(frame);
    }
    return () => {
      running = false;
      cancelAnimationFrame(raf);
      themeWatch.disconnect();
    };
  }, [size, variant, hue]);
  return (
    <div data-musing={variant} className={"flex items-center " + className}>
      <canvas ref={canvasRef} aria-hidden style={{ width: size, height: size }} />
    </div>
  );
}
