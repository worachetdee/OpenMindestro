export const CELL = 3;
export const MARK_HALF_SPAN = 6.5;
export const NODE_PAD = 10;
export const LABEL_PAD = 8;
export function nodeFootprint(
  r: number,
  opts?: {
    core?: boolean;
    labelled?: boolean;
  },
): number {
  const body = opts?.core ? MARK_HALF_SPAN * CELL : Math.max(12, (r + 1) * CELL);
  return body + (opts?.labelled ? LABEL_PAD : 0);
}
export function clearance(a: number, b: number): number {
  return a + b + NODE_PAD;
}
const cellCache = new Map<number, [number, number][]>();
export function circleCells(r: number): [number, number][] {
  const hit = cellCache.get(r);
  if (hit) return hit;
  const cells: [number, number][] = [];
  const ri = Math.ceil(r);
  for (let dy = -ri; dy <= ri; dy++)
    for (let dx = -ri; dx <= ri; dx++) if (dx * dx + dy * dy <= r * r + 0.4) cells.push([dx, dy]);
  cellCache.set(r, cells);
  return cells;
}
export function hashPhase(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return (Math.abs(h) % 628) / 100;
}
