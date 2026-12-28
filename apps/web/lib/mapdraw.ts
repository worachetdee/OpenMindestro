import { circleCells } from "@/lib/pixel";
import type { MapPalette } from "@/lib/theme";
import { canvasTypeFont } from "@/lib/typetheme";
export const PHYS = {
  spring: 0.09,
  hoverEase: 0.18,
  hoverSwell: 1.6,
  hoverSwellPeek: 1.4,
  dimEase: 0.13,
  dimTo: 0.15,
  magnet: { radius: 80, pull: 0.2, gain: 7, ease: 0.15 },
  bob: { rateX: 0.9, rateY: 0.7, phaseSkew: 1.3, amp: 1.6, ampPeek: 1.2 },
  camera: { flyEase: 0.12, flyK: 2.2, inertiaDecay: 0.9, flingBound: 1.5 },
  zoom: { wheel: 1.14, button: 1.3, min: 0.4, max: 8 },
  shimmer: 0.4,
  selectionBreath: 4,
  dragThreshold: 2,
} as const;
export const DASH_RELATED: readonly number[] = [3, 4];
export function bobX(t: number, phase: number, amp: number): number {
  return Math.sin(t * PHYS.bob.rateX + phase) * amp;
}
export function bobY(t: number, phase: number, amp: number): number {
  return Math.cos(t * PHYS.bob.rateY + phase * PHYS.bob.phaseSkew) * amp;
}
export function mapScale(cw: number, ch: number, extent: number, k: number): number {
  return (Math.min(cw, ch) / (2 * extent)) * k;
}
export function projectBody(
  body: {
    x: number;
    y: number;
  },
  view: {
    x: number;
    y: number;
    k: number;
  },
  extent: number,
  box: {
    vw: number;
    vh: number;
    cx: number;
    cy: number;
  },
): {
  ax: number;
  ay: number;
  scale: number;
} {
  const scale = mapScale(box.vw, box.vh, extent, view.k);
  return {
    ax: (body.x - view.x) * scale + box.cx,
    ay: (body.y - view.y) * scale + box.cy,
    scale,
  };
}
export function nodeColor(
  pal: MapPalette,
  isTask: boolean,
  status: "open" | "done" | null,
  alt = false,
): string {
  if (!isTask) return alt ? pal.nodeAlt : pal.node;
  return status === "done" ? pal.done : pal.task;
}
export interface PhantomRing {
  radius: number;
  dots: number;
  color: string;
  t: number;
  cell?: number;
}
export function drawNode(
  ctx: CanvasRenderingContext2D,
  o: {
    x: number;
    y: number;
    r: number;
    cell: number;
    color: string;
    alpha: number;
    phantom?: PhantomRing | null;
  },
): void {
  ctx.globalAlpha = o.alpha;
  if (o.phantom) {
    const { radius, dots, color, t } = o.phantom;
    const cell = o.phantom.cell ?? 2;
    ctx.fillStyle = color;
    for (let i = 0; i < dots; i++) {
      const a = (i / dots) * Math.PI * 2 + t * PHYS.shimmer;
      ctx.fillRect(
        Math.round(o.x + Math.cos(a) * radius - cell / 2),
        Math.round(o.y + Math.sin(a) * radius - cell / 2),
        cell,
        cell,
      );
    }
    return;
  }
  ctx.fillStyle = o.color;
  for (const [dx, dy] of circleCells(o.r)) {
    ctx.fillRect(
      Math.round(o.x + dx * o.cell - o.cell / 2),
      Math.round(o.y + dy * o.cell - o.cell / 2),
      Math.ceil(o.cell),
      Math.ceil(o.cell),
    );
  }
}
export const FACE_GRID = 11;
const FACE_SPAN: Record<number, number> = { 2: 11, 2.5: 11, 3: 11, 3.5: 11, 4: 9, 5: 11 };
const EYE_DX = 2;
const EYE_Y = 4;
const snapHalf = (v: number) => Math.trunc(v + (v < 0 ? -0.5 : 0.5));
const faceCache = new Map<number, boolean[][]>();
export function faceMask(r: number): boolean[][] {
  const hit = faceCache.get(r);
  if (hit) return hit;
  const src = circleCells(r);
  const inSrc = new Set(src.map(([x, y]) => `${x},${y}`));
  let ext = 0;
  for (const [x, y] of src) ext = Math.max(ext, Math.abs(x), Math.abs(y));
  const native = 2 * ext + 1;
  const span = FACE_SPAN[r] ?? native;
  const half = (span - 1) / 2;
  const mask: boolean[][] = [];
  for (let fy = 0; fy < FACE_GRID; fy++) {
    const row: boolean[] = [];
    for (let fx = 0; fx < FACE_GRID; fx++) {
      const tx = fx - 5;
      const ty = fy - 5;
      row.push(
        Math.abs(tx) <= half &&
          Math.abs(ty) <= half &&
          inSrc.has(`${snapHalf((tx * native) / span)},${snapHalf((ty * native) / span)}`),
      );
    }
    mask.push(row);
  }
  faceCache.set(r, mask);
  return mask;
}
export function drawPixelFace(
  ctx: CanvasRenderingContext2D,
  o: {
    x: number;
    y: number;
    r: number;
    cell: number;
    color: string;
    alpha: number;
    eyes?: {
      color: string;
      open: number;
      look?: {
        dx: number;
        dy: number;
      };
    } | null;
    phantom?: PhantomRing | null;
  },
): void {
  if (o.phantom) {
    drawNode(ctx, {
      x: o.x,
      y: o.y,
      r: o.r,
      cell: o.cell,
      color: o.color,
      alpha: o.alpha,
      phantom: o.phantom,
    });
    return;
  }
  ctx.globalAlpha = o.alpha;
  ctx.fillStyle = o.color;
  const mask = faceMask(o.r);
  const span = FACE_SPAN[o.r] ?? 2 * Math.ceil(o.r) + 1;
  const eff = (o.cell * FACE_GRID) / span;
  const off = (FACE_GRID - span) / 2;
  const half = (span * eff) / 2;
  const px = (f: number) => Math.round(o.x - half + (f - off) * eff);
  const py = (f: number) => Math.round(o.y - half + (f - off) * eff);
  for (let fy = 0; fy < FACE_GRID; fy++) {
    for (let fx = 0; fx < FACE_GRID; fx++) {
      if (mask[fy]![fx]) ctx.fillRect(px(fx), py(fy), px(fx + 1) - px(fx), py(fy + 1) - py(fy));
    }
  }
  if (o.eyes) {
    ctx.fillStyle = o.eyes.color;
    const clampLook = (v: number) => Math.max(-1, Math.min(1, v));
    const lx = clampLook(o.eyes.look?.dx ?? 0);
    const ly = clampLook(o.eyes.look?.dy ?? 0);
    const ey = EYE_Y + ly;
    const y0 = py(ey);
    const hFull = py(ey + 1) - y0;
    const lid = o.eyes.open >= 0.5 ? hFull : Math.max(1, Math.round(hFull / 2));
    for (const ex of [5 - EYE_DX + lx, 5 + EYE_DX + lx]) {
      ctx.fillRect(px(ex), y0, px(ex + 1) - px(ex), lid);
    }
  }
}
export function drawEdge(
  ctx: CanvasRenderingContext2D,
  o: {
    ax: number;
    ay: number;
    bx: number;
    by: number;
    color: string;
    alpha: number;
    width: number;
    dash?: readonly number[];
    cx?: number;
    cy?: number;
  },
): void {
  ctx.strokeStyle = o.color;
  ctx.globalAlpha = o.alpha;
  ctx.lineWidth = o.width;
  ctx.setLineDash(o.dash ? [...o.dash] : []);
  ctx.beginPath();
  ctx.moveTo(o.ax, o.ay);
  if (o.cx !== undefined && o.cy !== undefined) {
    ctx.quadraticCurveTo(o.cx, o.cy, o.bx, o.by);
  } else {
    ctx.lineTo(o.bx, o.by);
  }
  ctx.stroke();
  ctx.setLineDash([]);
}
type Label = {
  x: number;
  y: number;
  text: string;
  size: number;
  color: string;
  alpha?: number;
  medium?: boolean;
  maxChars?: number;
};
function labelText(o: Label): string {
  const max = o.maxChars ?? Infinity;
  if (o.text.length <= max) return o.text;
  const end = max - 1;
  const last = o.text.charCodeAt(end - 1);
  return o.text.slice(0, last >= 0xd800 && last <= 0xdbff ? end - 1 : end) + "…";
}
export function drawLabel(ctx: CanvasRenderingContext2D, o: Label): void {
  ctx.font = canvasTypeFont(o.size, o.medium);
  ctx.textAlign = "center";
  ctx.fillStyle = o.color;
  if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;
  ctx.fillText(labelText(o), o.x, o.y);
}
export type NodeCaption = Label & {
  priority: number;
  extra?: Label[];
};
export function drawNodeCaptions(
  ctx: CanvasRenderingContext2D,
  captions: NodeCaption[],
  width: number,
  height: number,
): void {
  const occupied: {
    left: number;
    right: number;
    top: number;
    bottom: number;
  }[] = [];
  const halfWidth = (line: Label) => {
    ctx.font = canvasTypeFont(line.size, line.medium);
    return ctx.measureText(labelText(line)).width / 2 + 3;
  };
  captions.sort((a, b) => b.priority - a.priority);
  for (const caption of captions) {
    const { x, y, size, extra } = caption;
    const top = y - size - 1;
    const bottom = (extra?.at(-1)?.y ?? y) + 4;
    if (top >= height || bottom <= 0) continue;
    let radius = halfWidth(caption);
    if (extra) for (const line of extra) radius = Math.max(radius, halfWidth(line));
    const left = x - radius,
      right = x + radius;
    if (left >= width || right <= 0) continue;
    if (occupied.some((r) => r.left < right && left < r.right && r.top < bottom && top < r.bottom))
      continue;
    occupied.push({ left, right, top, bottom });
    drawLabel(ctx, caption);
    if (extra) for (const line of extra) drawLabel(ctx, line);
  }
}
const MARK_RECTS: ReadonlyArray<readonly [number, number, number, number]> = [
  [-0.5, -6.5, 1, 13],
  [-6.5, -0.5, 13, 1],
  [-1.5, -3.5, 3, 7],
  [-3.5, -1.5, 7, 3],
];
export function drawMark(
  ctx: CanvasRenderingContext2D,
  o: {
    x: number;
    y: number;
    cell: number;
    color: string;
    alpha?: number;
  },
): void {
  ctx.fillStyle = o.color;
  if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;
  for (const [gx, gy, w, h] of MARK_RECTS) {
    ctx.fillRect(
      Math.round(o.x + gx * o.cell),
      Math.round(o.y + gy * o.cell),
      Math.round(w * o.cell),
      Math.round(h * o.cell),
    );
  }
  ctx.globalAlpha = 1;
}
