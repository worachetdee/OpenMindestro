import type { Editor } from "@tiptap/react";
import type { Node as PMNode } from "@tiptap/pm/model";
const MIN_DASHES = 3;
const MAX_DASHES = 30;
const NOMINAL_PX = 720;
const MIN_SHARE_PX = 60;
const RULE_LINE = /^\s*\|(?:\s*:?-+:?\s*\|)+\s*$/;
export function dashCounts(line: string): number[] | null {
  if (!RULE_LINE.test(line)) return null;
  const cells = line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|");
  const counts = cells.map((c) => (c.match(/-/g) ?? []).length);
  return counts.every((n) => n > 0) ? counts : null;
}
export function ruleFrom(shares: number[]): string {
  const total = shares.reduce((sum, s) => sum + s, 0);
  if (!total) return `| ${shares.map(() => "---").join(" | ")} |`;
  const smallest = Math.min(...shares.filter((s) => s > 0));
  const cells = shares.map((s) => {
    const n = Math.round((MIN_DASHES * s) / (smallest || s || 1));
    return "-".repeat(Math.min(MAX_DASHES, Math.max(MIN_DASHES, n || MIN_DASHES)));
  });
  return `| ${cells.join(" | ")} |`;
}
function allEqual(values: number[]): boolean {
  if (values.length < 2) return true;
  const first = values[0] ?? 0;
  return values.every((v) => Math.abs(v - first) <= Math.max(1, first * 0.02));
}
function docWidths(doc: PMNode): (number[] | null)[] {
  const out: (number[] | null)[] = [];
  doc.descendants((node) => {
    if (node.type.name !== "table") return true;
    const first = node.firstChild;
    if (!first) {
      out.push(null);
      return false;
    }
    const widths: number[] = [];
    first.forEach((cell) => {
      const raw = cell.attrs.colwidth as number[] | null | undefined;
      widths.push(Array.isArray(raw) && raw[0] ? raw[0] : 0);
    });
    if (!widths.some((w) => w > 0)) {
      out.push(null);
      return false;
    }
    const used = widths.reduce((sum, w) => sum + w, 0);
    const blanks = widths.filter((w) => !w).length;
    const each = blanks ? Math.max(MIN_SHARE_PX, Math.round((NOMINAL_PX - used) / blanks)) : 0;
    const full = widths.map((w) => w || each);
    out.push(allEqual(full) ? null : full);
    return false;
  });
  return out;
}
export function encodeTableWidths(md: string, doc: PMNode): string {
  const widths = docWidths(doc);
  if (!widths.some(Boolean)) return md;
  const lines = md.split("\n");
  let table = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const counts = dashCounts(lines[i] ?? "");
    if (!counts) continue;
    const share = widths[table];
    table += 1;
    if (!share || share.length !== counts.length) continue;
    lines[i] = ruleFrom(share);
  }
  return lines.join("\n");
}
export function readTableWidths(md: string): (number[] | null)[] {
  const out: (number[] | null)[] = [];
  for (const line of md.split("\n")) {
    const counts = dashCounts(line);
    if (!counts) continue;
    out.push(allEqual(counts) ? null : counts);
  }
  return out;
}
export function applyTableWidths(editor: Editor, md: string): boolean {
  const asked = readTableWidths(md);
  if (!asked.some(Boolean)) return false;
  const { state } = editor;
  const edits: {
    pos: number;
    colwidth: number[];
  }[] = [];
  let table = 0;
  state.doc.descendants((node, pos) => {
    if (node.type.name !== "table") return true;
    const share = asked[table];
    table += 1;
    const first = node.firstChild;
    if (!share || !first || first.childCount !== share.length) return false;
    const total = share.reduce((sum, s) => sum + s, 0) || 1;
    let offset = pos + 1 + 1;
    first.forEach((_cell, cellOffset, index) => {
      const px = Math.round((NOMINAL_PX * (share[index] ?? 1)) / total);
      edits.push({ pos: offset + cellOffset, colwidth: [px] });
    });
    node.forEach((row, rowOffset, rowIndex) => {
      if (!rowIndex) return;
      const rowStart = pos + 1 + rowOffset + 1;
      row.forEach((_cell, cellOffset, index) => {
        const px = Math.round((NOMINAL_PX * (share[index] ?? 1)) / total);
        edits.push({ pos: rowStart + cellOffset, colwidth: [px] });
      });
    });
    offset = 0;
    return false;
  });
  if (!edits.length) return false;
  const tr = state.tr;
  let wrote = false;
  for (const edit of edits) {
    const cell = state.doc.nodeAt(edit.pos);
    if (!cell) continue;
    const now = cell.attrs.colwidth as number[] | null | undefined;
    if (Array.isArray(now) && now[0] === edit.colwidth[0]) continue;
    tr.setNodeMarkup(edit.pos, undefined, {
      ...cell.attrs,
      colwidth: edit.colwidth,
    });
    wrote = true;
  }
  if (!wrote) return false;
  tr.setMeta("addToHistory", false);
  editor.view.dispatch(tr);
  return true;
}
export const MIN_SHARE = 5;
export function shiftShare(
  widths: number[],
  edge: number,
  delta: number,
  mins?: number[],
): {
  left: number;
  right: number;
} | null {
  const a = widths[edge];
  const b = widths[edge + 1];
  if (a === undefined || b === undefined) return null;
  const pair = a + b;
  const minLeft = Math.max(MIN_SHARE, mins?.[edge] ?? 0);
  const minRight = Math.max(MIN_SHARE, mins?.[edge + 1] ?? 0);
  if (minLeft + minRight >= pair) return null;
  const left = Math.min(pair - minRight, Math.max(minLeft, a + delta));
  return { left, right: pair - left };
}
export interface ColumnFit {
  pct: number[] | null;
  px: number[] | null;
}
export function fitColumns(shares: number[], floors: number[], avail: number): ColumnFit {
  const n = shares.length;
  if (!n || avail <= 0) return { pct: shares, px: null };
  const floorSum = floors.reduce((sum, f) => sum + (f || 0), 0);
  if (floorSum > avail) {
    return {
      pct: null,
      px: shares.map((s, i) => Math.max(floors[i] ?? 0, (s / 100) * avail)),
    };
  }
  const px = shares.map((s) => (s / 100) * avail);
  for (let pass = 0; pass < 8; pass += 1) {
    let owed = 0;
    for (let i = 0; i < n; i += 1) {
      const floor = floors[i] ?? 0;
      if ((px[i] ?? 0) < floor) {
        owed += floor - (px[i] ?? 0);
        px[i] = floor;
      }
    }
    if (owed <= 0.01) break;
    const slack = px.map((w, i) => Math.max(0, w - (floors[i] ?? 0)));
    const spare = slack.reduce((sum, s) => sum + s, 0);
    if (spare <= 0.01) break;
    const take = Math.min(owed, spare);
    for (let i = 0; i < n; i += 1) {
      px[i] = (px[i] ?? 0) - (take * (slack[i] ?? 0)) / spare;
    }
  }
  const total = px.reduce((sum, w) => sum + w, 0) || 1;
  return { pct: px.map((w) => (w / total) * 100), px: null };
}
export function sharesOf(count: number, declared: number[] | null): number[] {
  if (!declared || !declared.some((w) => w > 0)) {
    return Array.from({ length: count }, () => 100 / count);
  }
  const known = declared.reduce((sum, w) => sum + (w || 0), 0);
  const blanks = declared.filter((w) => !w).length;
  const each = blanks ? Math.max(MIN_SHARE, (100 - known) / blanks) : 0;
  const out = Array.from({ length: count }, (_, i) => declared[i] || each);
  const total = out.reduce((sum, w) => sum + w, 0) || 1;
  return out.map((w) => (w / total) * 100);
}
