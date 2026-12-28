"use client";
import { useEffect, useRef, useState } from "react";
import { observeBackground } from "@/lib/background";
import { PHYS, bobX, bobY, drawNode } from "@/lib/mapdraw";
import { hashPhase } from "@/lib/pixel";
import { useWorkspaceCovered } from "@/lib/workspace-visibility";
import { readMapPalette } from "@/lib/theme";
const BODIES = 26;
const PHANTOMS = 4;
const EDGE = 24;
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
interface Star {
  u: number;
  v: number;
  vx: number;
  vy: number;
  r: number;
  cell: number;
  alpha: number;
  phase: number;
  rate: number;
  phantom: boolean;
}
function buildSky(): Star[] {
  const rand = mulberry32(0x6d1d);
  const stars: Star[] = [];
  for (let i = 0; i < BODIES + PHANTOMS; i++) {
    const speed = 0.25 + rand() * 0.65;
    const dir = rand() * Math.PI * 2;
    stars.push({
      u: rand(),
      v: rand(),
      vx: Math.cos(dir) * speed,
      vy: Math.sin(dir) * speed,
      r: rand() < 0.3 ? 2 : 1,
      cell: 2 + Math.round(rand()),
      alpha: 0.05 + rand() * 0.11,
      phase: hashPhase(`sky-${i}`),
      rate: 0.4 + rand() * 0.9,
      phantom: i >= BODIES,
    });
  }
  return stars;
}
const wrap = (n: number, m: number) => ((n % m) + m) % m;
export function GreetingBackdrop({ faded, ambient = false }: { faded: boolean; ambient?: boolean }) {
  const [replaced, setReplaced] = useState(false);
  useEffect(() => {
    if (!ambient) return observeBackground((effect) => setReplaced(effect !== "none"));
  }, [ambient]);
  const covered = useWorkspaceCovered();
  if (covered || (replaced && !ambient)) return null;
  return <ParticleSky faded={faded} ambient={ambient} />;
}
function ParticleSky({ faded, ambient }: { faded: boolean; ambient: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let pal = readMapPalette();
    const stars = buildSky();
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const once = () => {
      if (running && !raf && !document.hidden) raf = requestAnimationFrame(draw);
    };
    const themeWatch = new MutationObserver(() => {
      pal = readMapPalette();
      once();
    });
    themeWatch.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-dim", "data-palette"],
    });
    let needResize = true;
    const ro = new ResizeObserver(() => {
      needResize = true;
      once();
    });
    ro.observe(canvas);
    let raf = 0;
    let running = true;
    let width = 0,
      height = 0,
      last = 0;
    const draw = (now: number) => {
      raf = 0;
      if (!running || document.hidden) return;
      const still = motion.matches;
      if (!still) raf = requestAnimationFrame(draw);
      if (!still && !needResize && now - last < 32) return;
      last = now;
      if (needResize) {
        width = canvas.clientWidth;
        height = canvas.clientHeight;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.round(width * dpr);
        const h = Math.round(height * dpr);
        if (canvas.width !== w) canvas.width = w;
        if (canvas.height !== h) canvas.height = h;
        needResize = false;
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, width, height);
      const t = still ? 0 : now / 1000;
      for (const s of stars) {
        const x =
          wrap(s.u * width + s.vx * t + EDGE, width + 2 * EDGE) - EDGE + bobX(t, s.phase, PHYS.bob.amp);
        const y =
          wrap(s.v * height + s.vy * t + EDGE, height + 2 * EDGE) -
          EDGE +
          bobY(t, s.phase, PHYS.bob.amp);
        const g = 0.5 + 0.5 * Math.sin(t * s.rate + s.phase * 2);
        const alpha = s.alpha * (0.35 + 0.65 * g * g);
        drawNode(ctx, {
          x,
          y,
          r: s.r,
          cell: s.cell,
          color: pal.node,
          alpha,
          phantom: s.phantom ? { radius: 4 + s.r * 2, dots: 8, color: pal.ink2, t } : null,
        });
      }
      ctx.globalAlpha = 1;
    };
    const resume = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      once();
    };
    document.addEventListener("visibilitychange", resume);
    motion.addEventListener("change", resume);
    once();
    return () => {
      running = false;
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", resume);
      motion.removeEventListener("change", resume);
      ro.disconnect();
      themeWatch.disconnect();
    };
  }, []);
  return (
    <canvas
      ref={ref}
      aria-hidden
      data-draft-sky={ambient ? undefined : true}
      data-particles={ambient || undefined}
      className={`pointer-events-none absolute inset-0 -z-10 h-full w-full transition-opacity duration-300 ease-out motion-reduce:transition-none ${faded ? "opacity-0" : "opacity-100"}`}
    />
  );
}
