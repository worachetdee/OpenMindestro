"use client";
import { useEffect, useRef } from "react";
import { bobX, bobY, drawPixelFace, drawMark, drawNode, PHYS } from "@/lib/mapdraw";
import { readMapPalette } from "@/lib/theme";
export const AVATAR_FORMS: {
  r?: number;
  phantom?: boolean;
  mark?: boolean;
}[] = [
  { mark: true },
  { r: 4 },
  { r: 2 },
  { r: 5 },
  { r: 2.5 },
  { r: 3 },
  { r: 4, phantom: true },
  { r: 3.5 },
];
export const AVATAR_KEY = "om-profile-avatar";
export function readAvatarForm(): number {
  try {
    const n = Number(localStorage.getItem(AVATAR_KEY));
    return Number.isInteger(n) && n >= 0 && n < AVATAR_FORMS.length ? n : 0;
  } catch {
    return 0;
  }
}
export function AvatarNode({
  form = 0,
  size = 24,
  hue,
  eyes = false,
  live = false,
}: {
  form?: number;
  size?: number;
  hue?: string;
  eyes?: boolean;
  live?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const spec = AVATAR_FORMS[form] ?? AVATAR_FORMS[0]!;
    const draw = (
      look?: {
        dx: number;
        dy: number;
      },
      open = 1,
      bob?: {
        x: number;
        y: number;
      },
    ) => {
      const pal = readMapPalette();
      let ink = hue;
      if (ink) {
        const m = /^var\((--[^)]+)\)$/.exec(ink.trim());
        if (m?.[1]) {
          ink = getComputedStyle(document.documentElement).getPropertyValue(m[1]).trim() || undefined;
        }
      }
      const dpr = window.devicePixelRatio || 1;
      canvas.width = size * dpr;
      canvas.height = size * dpr;
      canvas.style.width = `${size}px`;
      canvas.style.height = `${size}px`;
      const CELL = 4;
      const natural = (spec.mark ? 14 : eyes ? 13 : 2 * (spec.r ?? 4) + 2) * CELL;
      const s = (size / natural) * dpr;
      ctx.setTransform(s, 0, 0, s, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, natural, natural);
      if (spec.mark) {
        drawMark(ctx, {
          x: natural / 2,
          y: natural / 2,
          cell: CELL,
          color: ink ?? pal.node,
          alpha: 1,
        });
      } else {
        (eyes ? drawPixelFace : drawNode)(ctx, {
          x: natural / 2 + (bob?.x ?? 0),
          y: natural / 2 + (bob?.y ?? 0),
          r: spec.r ?? 4,
          cell: CELL,
          color: ink ?? pal.node,
          alpha: 1,
          eyes: eyes ? { color: pal.ground, open, look } : null,
          phantom: spec.phantom
            ? {
                radius: natural * 0.36,
                dots: 8,
                color: pal.ink2,
                t: 0,
                cell: CELL,
              }
            : null,
        });
      }
    };
    const alive =
      live &&
      eyes &&
      !spec.mark &&
      !spec.phantom &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!alive) {
      draw();
      const themeWatch = new MutationObserver(() => draw());
      themeWatch.observe(document.documentElement, { attributes: true });
      return () => themeWatch.disconnect();
    }
    const look = { x: 0, y: 0 };
    const target = { x: 0, y: 0 };
    const onMove = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      const vx = event.clientX - (box.left + box.width / 2);
      const vy = event.clientY - (box.top + box.height / 2);
      const d = Math.hypot(vx, vy);
      const on = d < box.width;
      target.x = on ? 0 : vx / d;
      target.y = on ? 0 : vy / d;
    };
    window.addEventListener("pointermove", onMove);
    let raf = 0;
    const tick = (ms: number) => {
      const t = ms / 1000;
      look.x += (target.x - look.x) * PHYS.magnet.ease;
      look.y += (target.y - look.y) * PHYS.magnet.ease;
      draw({ dx: look.x, dy: look.y }, t % 4.6 >= 0.14 ? 1 : 0, {
        x: bobX(t, 0, PHYS.bob.ampPeek),
        y: bobY(t, 0, PHYS.bob.ampPeek),
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
    };
  }, [form, size, hue, eyes, live]);
  return <canvas ref={canvasRef} aria-hidden />;
}
