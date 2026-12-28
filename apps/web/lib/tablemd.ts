import { Table } from "@tiptap/extension-table";
import type { Node as PMNode, Schema } from "@tiptap/pm/model";
import { TableMap } from "@tiptap/pm/tables";
type NodeSerializer = (state: MdState, node: PMNode, parent: PMNode | null, index: number) => void;
interface MdState {
  nodes: Record<string, NodeSerializer>;
  marks: Record<string, unknown>;
  options: object;
  out: string;
  inTable: boolean;
  closed: PMNode | null;
  write(content?: string): void;
  ensureNewLine(): void;
  closeBlock(node: PMNode): void;
  render(node: PMNode | FlushNode, parent: PMNode | null, index: number): void;
  renderInline(parent: PMNode, fromBlockStart?: boolean): void;
}
type MdStateClass = new (nodes: MdState["nodes"], marks: MdState["marks"], options: object) => MdState;
interface FlushNode {
  type: {
    name: string;
  };
}
const FLUSH: FlushNode = { type: { name: "__tablemd_flush" } };
const MARKER = { bullet: "• ", todo: "☐ ", done: "☑ " } as const;
function hasSpan(cell: PMNode): boolean {
  return cell.attrs.colspan > 1 || cell.attrs.rowspan > 1;
}
function markAttrsUnsafe(node: PMNode): boolean {
  return node.marks.some((mark) =>
    Object.values(mark.attrs).some(
      (value) => typeof value === "string" && /[|\r\n\u2028\u2029]/.test(value),
    ),
  );
}
export function builtinSafe(table: PMNode): boolean {
  const first = table.firstChild;
  if (!first || !first.childCount) return false;
  const width = first.childCount;
  let ok = true;
  table.forEach((row, _offset, r) => {
    if (!ok) return;
    if (row.childCount !== width) {
      ok = false;
      return;
    }
    row.forEach((cell) => {
      if (!ok) return;
      if (hasSpan(cell) || cell.childCount !== 1) {
        ok = false;
        return;
      }
      if ((r === 0) !== (cell.type.name === "tableHeader")) {
        ok = false;
        return;
      }
      const block = cell.firstChild!;
      if (!block.isTextblock || (block.type.spec.code && block.textContent.includes("\n"))) {
        ok = false;
        return;
      }
      block.descendants((inline) => {
        if (!ok) return false;
        if (!inline.isText) ok = false;
        else if (inline.text!.includes("|") || inline.text!.includes("\n")) ok = false;
        else if (markAttrsUnsafe(inline)) ok = false;
        return true;
      });
    });
  });
  return ok;
}
function builtinGfm(state: MdState, node: PMNode): void {
  state.inTable = true;
  node.forEach((row, _p, i) => {
    state.write("| ");
    row.forEach((col, _p2, j) => {
      if (j) state.write(" | ");
      const cellContent = col.firstChild!;
      if (cellContent.textContent.trim()) state.renderInline(cellContent);
    });
    state.write(" |");
    state.ensureNewLine();
    if (!i) {
      const delimiterRow = Array.from({ length: row.childCount })
        .map(() => "---")
        .join(" | ");
      state.write(`| ${delimiterRow} |`);
      state.ensureNewLine();
    }
  });
  state.closeBlock(node);
  state.inTable = false;
}
export type Segment =
  | {
      inline: PMNode[];
    }
  | {
      image: PMNode;
    };
function trimEdges(inline: PMNode[], schema: Schema): void {
  while (inline.length) {
    const last = inline[inline.length - 1]!;
    if (!last.isText) break;
    const text = last.text!.replace(/\s+$/, "");
    if (text) {
      inline[inline.length - 1] = schema.text(text, last.marks);
      break;
    }
    inline.pop();
  }
  while (inline.length) {
    const first = inline[0]!;
    if (!first.isText) break;
    const text = first.text!.replace(/^\s+/, "");
    if (text) {
      inline[0] = schema.text(text, first.marks);
      break;
    }
    inline.shift();
  }
}
export function flattenCell(
  cell: PMNode,
  schema: Schema,
  {
    trim = true,
  }: {
    trim?: boolean;
  } = {},
): Segment[] {
  const segments: Segment[] = [];
  let current: PMNode[] | null = null;
  const pushInline = (nodes: PMNode[]) => {
    if (!current) {
      current = [];
      segments.push({ inline: current });
    } else if (current.length) {
      current.push(schema.text(" "));
    }
    current.push(...nodes);
  };
  const walk = (node: PMNode, marker: string) => {
    node.forEach((child, _offset, i) => {
      const lead = i === 0 ? marker : "";
      if (child.isTextblock && child.type.spec.code) {
        const text = child.textContent.replace(/\s*\n+\s*/g, " ").trim();
        const code = schema.marks.code;
        if (text || lead)
          pushInline([
            ...(lead ? [schema.text(lead)] : []),
            ...(text ? [schema.text(text, code ? [code.create()] : [])] : []),
          ]);
        return;
      }
      if (child.isTextblock) {
        const inline: PMNode[] = [];
        child.forEach((piece) => {
          if (piece.type.name === "hardBreak") inline.push(schema.text(" "));
          else if (piece.isInline) inline.push(piece);
        });
        if (trim) trimEdges(inline, schema);
        if (inline.length || lead) pushInline([...(lead ? [schema.text(lead)] : []), ...inline]);
        return;
      }
      if (child.type.name === "image") {
        current = null;
        segments.push({ image: child });
        return;
      }
      if (child.isLeaf) return;
      let mark = "";
      if (child.type.name === "taskItem") mark = child.attrs.checked ? MARKER.done : MARKER.todo;
      else if (child.type.name === "listItem")
        mark = node.type.name === "orderedList" ? `${(node.attrs.start ?? 1) + i}. ` : MARKER.bullet;
      walk(child, mark || lead);
    });
  };
  walk(cell, "");
  return segments;
}
function cellMarkdown(state: MdState, cell: PMNode): string {
  const segments = flattenCell(cell, cell.type.schema);
  if (!segments.length) return "";
  const nodes: MdState["nodes"] = {
    ...state.nodes,
    [FLUSH.type.name]: () => {},
  };
  const Sub = state.constructor as unknown as MdStateClass;
  const sub = new Sub(nodes, state.marks, state.options);
  sub.inTable = true;
  sub.out = "| ";
  const paragraph = cell.type.schema.nodes.paragraph!;
  segments.forEach((segment, k) => {
    if (k) sub.out += " ";
    if ("image" in segment) sub.render(segment.image, cell, 0);
    else sub.renderInline(paragraph.create(null, segment.inline), k === 0);
    sub.render(FLUSH, null, 0);
  });
  return sub.out
    .slice(2)
    .replace(/\s*[\r\n\u2028\u2029]+\s*/g, " ")
    .trim()
    .replace(/\|/g, "\\|");
}
function gridOrigins(table: PMNode): {
  width: number;
  rows: (PMNode | null)[][];
} {
  const map = TableMap.get(table);
  const { width, height } = map;
  const rows: (PMNode | null)[][] = [];
  for (let r = 0; r < height; r += 1) {
    const row: (PMNode | null)[] = [];
    for (let c = 0; c < width; c += 1) {
      const i = r * width + c;
      const pos = map.map[i] ?? 0;
      const origin =
        pos !== 0 && (c === 0 || map.map[i - 1] !== pos) && (r === 0 || map.map[i - width] !== pos);
      row.push(origin ? table.nodeAt(pos) : null);
    }
    rows.push(row);
  }
  return { width, rows };
}
function totalGfm(state: MdState, node: PMNode): void {
  const grid = gridOrigins(node);
  const width = Math.max(1, grid.width);
  const rows = grid.rows.length ? grid.rows : [[]];
  state.inTable = true;
  rows.forEach((row, r) => {
    const cells = row.map((cell) => (cell ? cellMarkdown(state, cell) : ""));
    while (cells.length < width) cells.push("");
    state.write("| " + cells.join(" | ") + " |");
    state.ensureNewLine();
    if (r === 0) {
      state.write("| " + Array.from({ length: width }, () => "---").join(" | ") + " |");
      state.ensureNewLine();
    }
  });
  state.closeBlock(node);
  state.inTable = false;
}
export function serializeTable(
  state: MdState,
  node: PMNode,
  parent?: PMNode | null,
  index?: number,
): void {
  const before = parent && index ? parent.child(index - 1) : null;
  if (before?.type.name === "image" && !state.closed) state.closed = node;
  if (builtinSafe(node)) builtinGfm(state, node);
  else totalGfm(state, node);
}
export const TableMarkdown = Table.extend({
  addStorage() {
    return {
      ...this.parent?.(),
      markdown: { serialize: serializeTable, parse: {} },
    };
  },
});
