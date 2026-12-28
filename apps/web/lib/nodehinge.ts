export type NodeHingeSide = "top" | "bottom" | "left" | "right";
export const NODE_HINGE_LENGTH = 14;
const NODE_HINGE_HALF_BASE = 11;
const NODE_HINGE_BODY_OVERLAP = 3;
const NODE_HINGE_STROKE_RECESS = 0.75;
export function pointNodePanel(
  panel: HTMLElement,
  side: NodeHingeSide,
  nodeX: number,
  nodeY: number,
  width: number,
  height: number,
): void {
  const svg = panel.querySelector<SVGSVGElement>(
    ":scope > [data-node-panel-morph-shell] > [data-node-panel-pointer]",
  );
  const fill = svg?.querySelector<SVGPathElement>("[data-node-panel-pointer-fill]");
  const stroke = svg?.querySelector<SVGPathElement>("[data-node-panel-pointer-stroke]");
  if (!svg || !fill || !stroke) return;
  const over =
    side === "top"
      ? nodeY >= 0
      : side === "bottom"
        ? nodeY <= height
        : side === "left"
          ? nodeX >= 0
          : nodeX <= width;
  if (over) {
    panel.dataset.pointerSide = "none";
    fill.setAttribute("d", "");
    stroke.setAttribute("d", "");
    return;
  }
  const CORNER_CLEAR = 14;
  const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(value, high));
  const safeX = clamp(
    nodeX,
    CORNER_CLEAR + NODE_HINGE_HALF_BASE,
    width - CORNER_CLEAR - NODE_HINGE_HALF_BASE,
  );
  const safeY = clamp(
    nodeY,
    CORNER_CLEAR + NODE_HINGE_HALF_BASE,
    height - CORNER_CLEAR - NODE_HINGE_HALF_BASE,
  );
  const left = safeX - NODE_HINGE_HALF_BASE;
  const right = safeX + NODE_HINGE_HALF_BASE;
  const top = safeY - NODE_HINGE_HALF_BASE;
  const bottom = safeY + NODE_HINGE_HALF_BASE;
  const fillD =
    side === "top"
      ? `M ${left} ${NODE_HINGE_BODY_OVERLAP} L ${left} 0 L ${nodeX} ${nodeY} L ${right} 0 L ${right} ${NODE_HINGE_BODY_OVERLAP} Z`
      : side === "bottom"
        ? `M ${left} ${height - NODE_HINGE_BODY_OVERLAP} L ${left} ${height} L ${nodeX} ${nodeY} L ${right} ${height} L ${right} ${height - NODE_HINGE_BODY_OVERLAP} Z`
        : side === "left"
          ? `M ${NODE_HINGE_BODY_OVERLAP} ${top} L 0 ${top} L ${nodeX} ${nodeY} L 0 ${bottom} L ${NODE_HINGE_BODY_OVERLAP} ${bottom} Z`
          : `M ${width - NODE_HINGE_BODY_OVERLAP} ${top} L ${width} ${top} L ${nodeX} ${nodeY} L ${width} ${bottom} L ${width - NODE_HINGE_BODY_OVERLAP} ${bottom} Z`;
  const strokeD = (() => {
    if (side === "top") {
      const y = -NODE_HINGE_STROKE_RECESS;
      const t = NODE_HINGE_STROKE_RECESS / Math.max(1, -nodeY);
      const lx = left + (nodeX - left) * t;
      const rx = right + (nodeX - right) * t;
      return `M ${lx} ${y} L ${nodeX} ${nodeY} L ${rx} ${y}`;
    }
    if (side === "bottom") {
      const y = height + NODE_HINGE_STROKE_RECESS;
      const t = NODE_HINGE_STROKE_RECESS / Math.max(1, nodeY - height);
      const lx = left + (nodeX - left) * t;
      const rx = right + (nodeX - right) * t;
      return `M ${lx} ${y} L ${nodeX} ${nodeY} L ${rx} ${y}`;
    }
    if (side === "left") {
      const x = -NODE_HINGE_STROKE_RECESS;
      const t = NODE_HINGE_STROKE_RECESS / Math.max(1, -nodeX);
      const ty = top + (nodeY - top) * t;
      const by = bottom + (nodeY - bottom) * t;
      return `M ${x} ${ty} L ${nodeX} ${nodeY} L ${x} ${by}`;
    }
    const x = width + NODE_HINGE_STROKE_RECESS;
    const t = NODE_HINGE_STROKE_RECESS / Math.max(1, nodeX - width);
    const ty = top + (nodeY - top) * t;
    const by = bottom + (nodeY - bottom) * t;
    return `M ${x} ${ty} L ${nodeX} ${nodeY} L ${x} ${by}`;
  })();
  panel.dataset.pointerSide = side;
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  fill.setAttribute("d", fillD);
  stroke.setAttribute("d", strokeD);
}
