"use client";
import { useEffect, useRef } from "react";
import { AVATAR_FORMS } from "@/components/AvatarNode";
import { PHYS, bobX, bobY, drawMark, drawNode } from "@/lib/mapdraw";
import { hashPhase } from "@/lib/pixel";
import { useWorkspaceCovered } from "@/lib/workspace-visibility";
import { readMapPalette } from "@/lib/theme";
export function DraftNode({
  mark = false,
  form,
  size = 104,
}: {
  mark?: boolean;
  form?: number;
  size?: number;
} = {}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const covered = useWorkspaceCovered();
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || (covered && canvas.closest("[data-app-shell]"))) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let pal = readMapPalette();
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const themeWatch = new MutationObserver(() => {
      pal = readMapPalette();
      refresh();
    });
    themeWatch.observe(document.documentElement, { attributes: true });
    const phase = hashPhase("draft");
    const SIZE = 104;
    const scale = size / SIZE;
    let dpr = 0;
    const sizeCanvas = () => {
      canvas.width = size * dpr;
      canvas.height = size * dpr;
    };
    let raf = 0;
    let last = -Infinity;
    const refresh = () => {
      cancelAnimationFrame(raf);
      last = -Infinity;
      if (!document.hidden) raf = requestAnimationFrame(frame);
    };
    const frame = (now: number) => {
      if (document.hidden) return;
      if (!motion.matches) raf = requestAnimationFrame(frame);
      if (now - last < 32) return;
      last = now;
      const live = window.devicePixelRatio || 1;
      if (live !== dpr) {
        dpr = live;
        sizeCanvas();
      }
      const t = motion.matches ? 0 : now / 1000;
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, SIZE, SIZE);
      const x = SIZE / 2 + bobX(t, phase, PHYS.bob.amp / scale);
      const y = SIZE / 2 + bobY(t, phase, PHYS.bob.amp / scale);
      const spec = form !== undefined ? (AVATAR_FORMS[form] ?? AVATAR_FORMS[0]) : null;
      if (spec ? spec.mark : mark) {
        drawMark(ctx, { x, y, cell: 4, color: pal.node, alpha: 1 });
      } else {
        drawNode(ctx, {
          x,
          y,
          r: spec?.r ?? 4,
          cell: 5,
          color: pal.node,
          alpha: 1,
          phantom: spec?.phantom
            ? {
                radius: SIZE * 0.36,
                dots: 8,
                color: pal.ink2,
                t,
                cell: 5,
              }
            : null,
        });
      }
    };
    window.addEventListener("resize", refresh);
    document.addEventListener("visibilitychange", refresh);
    motion.addEventListener("change", refresh);
    refresh();
    return () => {
      window.removeEventListener("resize", refresh);
      document.removeEventListener("visibilitychange", refresh);
      motion.removeEventListener("change", refresh);
      cancelAnimationFrame(raf);
      themeWatch.disconnect();
    };
  }, [mark, form, size, covered]);
  return <canvas ref={ref} aria-hidden style={{ width: size, height: size }} />;
}
