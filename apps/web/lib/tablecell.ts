import { getTextContentFromNodes, type Editor } from "@tiptap/core";
import { Fragment, Slice, type Node as PMNode, type ResolvedPos, type Schema } from "@tiptap/pm/model";
import {
  Plugin,
  PluginKey,
  Selection,
  TextSelection,
  type EditorState,
  type Transaction,
} from "@tiptap/pm/state";
import { CellSelection, TableMap } from "@tiptap/pm/tables";
import { dropPoint } from "@tiptap/pm/transform";
import type { EditorView } from "@tiptap/pm/view";
import { flattenCell } from "@/lib/tablemd";
export function cellDepth($pos: ResolvedPos): number {
  for (let d = $pos.depth; d > 0; d -= 1) {
    const role = $pos.node(d).type.spec.tableRole;
    if (role === "cell" || role === "header_cell") return d;
  }
  return -1;
}
function headCell(state: EditorState): ResolvedPos | null {
  const sel = state.selection;
  if (sel instanceof CellSelection) return sel.$headCell;
  const d = cellDepth(sel.$head);
  if (d < 0) return null;
  const a = cellDepth(sel.$anchor);
  if (a < 0 || sel.$anchor.before(a) !== sel.$head.before(d)) return null;
  return state.doc.resolve(sel.$head.before(d));
}
export function cellEnter(state: EditorState, dispatch?: (tr: Transaction) => void): boolean {
  const $cell = headCell(state);
  if (!$cell) return false;
  const table = $cell.node(-1);
  const tableStart = $cell.start(-1);
  const map = TableMap.get(table);
  const next = map.nextCell($cell.pos - tableStart, "vert", 1);
  const tr = state.tr;
  if (next != null) {
    const cellPos = tableStart + next;
    const cell = table.nodeAt(next)!;
    let hasText = false;
    cell.descendants((node) => {
      if (node.isTextblock) hasText = true;
      return !hasText;
    });
    if (!hasText) {
      const at = cellPos + cell.nodeSize - 1;
      tr.insert(at, state.schema.nodes.paragraph!.create());
      tr.setSelection(TextSelection.create(tr.doc, at + 1));
      dispatch?.(tr.scrollIntoView());
      return true;
    }
    const $end = tr.doc.resolve(cellPos + cell.nodeSize - 1);
    let sel: Selection | null = TextSelection.findFrom($end, -1, true);
    if (!sel || sel.from <= cellPos || sel.from >= cellPos + cell.nodeSize)
      sel = Selection.near($end, -1);
    tr.setSelection(sel);
  } else {
    const after = tableStart - 1 + table.nodeSize;
    const $after = tr.doc.resolve(after);
    const nodeAfter = $after.nodeAfter;
    if (nodeAfter && nodeAfter.isTextblock && !nodeAfter.type.spec.code) {
      tr.setSelection(TextSelection.create(tr.doc, after + 1));
    } else {
      const paragraph = state.schema.nodes.paragraph!;
      const index = $after.index();
      if (!$after.parent.canReplaceWith(index, index, paragraph)) return true;
      tr.insert(after, paragraph.create());
      tr.setSelection(TextSelection.create(tr.doc, after + 1));
    }
  }
  dispatch?.(tr.scrollIntoView());
  return true;
}
export const CELL_LITERAL: readonly RegExp[] = [
  /^\s*([-+*])\s$/,
  /^(\d+)\.\s$/,
  /^\s*(\[([( |x])?\])\s$/,
  /^\s*>\s$/,
  /^(#{1,6})\s$/,
  /^```([a-z]+)?[\s\n]$/,
  /^~~~([a-z]+)?[\s\n]$/,
  /^(?:---|—-|___\s|\*\*\*\s)$/,
];
export function cellLiteralInput(state: EditorState, from: number, text: string): boolean {
  const $from = state.doc.resolve(from);
  if (cellDepth($from) < 0) return false;
  if (!$from.parent.isTextblock || $from.parent.type.spec.code) return false;
  const before = getTextContentFromNodes($from) + text;
  return CELL_LITERAL.some((rule) => rule.test(before));
}
export function isCellSlice(slice: Slice): boolean {
  if (slice.size === 0) return false;
  let { content, openStart, openEnd } = slice;
  while (
    content.childCount === 1 &&
    ((openStart > 0 && openEnd > 0) || content.child(0).type.spec.tableRole === "table")
  ) {
    openStart -= 1;
    openEnd -= 1;
    content = content.child(0).content;
  }
  const role = content.firstChild?.type.spec.tableRole;
  return role === "row" || role === "cell" || role === "header_cell";
}
export function flattenSlice(slice: Slice, schema: Schema): Slice {
  const paragraph = schema.nodes.paragraph!;
  let { content, openStart, openEnd } = slice;
  while (content.childCount === 1 && openStart > 1 && openEnd > 1 && !content.firstChild!.isTextblock) {
    content = content.firstChild!.content;
    openStart -= 1;
    openEnd -= 1;
  }
  const only = content.childCount === 1 ? content.firstChild! : null;
  if (only?.isTextblock && openStart > 0 && openEnd > 0) {
    const words: PMNode[] = [];
    only.forEach((piece) => {
      if (piece.type.name === "hardBreak") words.push(schema.text(" "));
      else if (piece.isText) {
        const text = piece.text!.replace(/[\r\n\u2028\u2029]+/g, " ");
        words.push(only.type.spec.code ? schema.text(text) : schema.text(text, piece.marks));
      } else if (piece.isInline) words.push(piece);
    });
    return new Slice(Fragment.from(paragraph.create(null, words.length ? words : null)), 1, 1);
  }
  const host = paragraph.create(null, null);
  const images: PMNode[] = [];
  const inline: PMNode[] = [];
  content.forEach((node) => {
    const wrapped = schema.nodes.tableCell?.create(
      null,
      node.isBlock ? node : host.copy(Fragment.from(node)),
    );
    if (!wrapped) return;
    const segments = flattenCell(wrapped, schema, { trim: false });
    for (const segment of segments) {
      if ("image" in segment) images.push(segment.image);
      else if (segment.inline.length) {
        if (inline.length) inline.push(schema.text(" "));
        inline.push(...segment.inline);
      }
    }
  });
  const line = paragraph.create(null, inline.length ? Fragment.fromArray(inline) : null);
  if (!images.length) return new Slice(Fragment.from(line), 1, 1);
  return new Slice(Fragment.fromArray([line, ...images]), 1, 0);
}
function cellIsLine(cell: PMNode): boolean {
  if (cell.childCount !== 1) return false;
  const only = cell.firstChild!;
  if (only.type.name !== "paragraph") return false;
  let plain = true;
  only.forEach((child) => {
    if (child.type.name === "hardBreak") plain = false;
  });
  return plain;
}
function cellHasImage(cell: PMNode): boolean {
  let found = false;
  cell.descendants((node) => {
    if (node.type.name === "image") found = true;
    return !found;
  });
  return found;
}
function cellLine(cell: PMNode, schema: Schema): PMNode {
  const inline: PMNode[] = [];
  for (const segment of flattenCell(cell, schema)) {
    if ("image" in segment) continue;
    if (inline.length) inline.push(schema.text(" "));
    inline.push(...segment.inline);
  }
  return schema.nodes.paragraph!.create(null, inline.length ? Fragment.fromArray(inline) : null);
}
function flattenCells(slice: Slice, schema: Schema): Slice {
  let changed = false;
  const walk = (fragment: Fragment): Fragment => {
    const out: PMNode[] = [];
    fragment.forEach((node) => {
      const role = node.type.spec.tableRole;
      if (role === "cell" || role === "header_cell") {
        if (cellIsLine(node) || cellHasImage(node)) {
          out.push(node);
          return;
        }
        changed = true;
        out.push(node.type.create(node.attrs, cellLine(node, schema), node.marks));
      } else if (role === "row" || role === "table") out.push(node.copy(walk(node.content)));
      else out.push(node);
    });
    return Fragment.fromArray(out);
  };
  const content = walk(slice.content);
  return changed ? new Slice(content, slice.openStart, slice.openEnd) : slice;
}
const BLOCK_SHORTCUTS = [
  "Mod-Shift-7",
  "Mod-Shift-8",
  "Mod-Shift-9",
  "Mod-Shift-b",
  "Mod-Alt-c",
  "Mod-Alt-1",
  "Mod-Alt-2",
  "Mod-Alt-3",
  "Mod-Alt-4",
  "Mod-Alt-5",
  "Mod-Alt-6",
];
export function cellShortcuts(editor: Editor): Record<string, () => boolean> {
  const enter = () => cellEnter(editor.state, (tr) => editor.view.dispatch(tr));
  const swallowInCell = () => headCell(editor.state) !== null;
  return {
    Enter: enter,
    "Shift-Enter": enter,
    "Mod-Enter": enter,
    ...Object.fromEntries(BLOCK_SHORTCUTS.map((key) => [key, swallowInCell])),
  };
}
function blockSignature(cell: PMNode): string {
  const names: string[] = [];
  cell.descendants((node) => {
    if (node.isBlock && node.type.name !== "paragraph" && node.type.name !== "image")
      names.push(node.type.name);
    return true;
  });
  return names.join(",");
}
export const cellGuardKey = new PluginKey("tableCellGuard");
export function cellGuardPlugin(): Plugin {
  const dropping = new WeakSet<EditorView>();
  return new Plugin({
    key: cellGuardKey,
    filterTransaction(tr, state) {
      if (!tr.docChanged) return true;
      const byRule = state.plugins.some(
        (plugin) =>
          (
            plugin.spec as {
              isInputRules?: boolean;
            }
          ).isInputRules && tr.getMeta(plugin),
      );
      if (!byRule) return true;
      const $before = state.selection.$from;
      const depthBefore = cellDepth($before);
      if (depthBefore < 0) return true;
      const $after = tr.doc.resolve(tr.mapping.map($before.pos));
      const depthAfter = cellDepth($after);
      if (depthAfter < 0) return true;
      return blockSignature($before.node(depthBefore)) === blockSignature($after.node(depthAfter));
    },
    props: {
      handleTextInput(view, from, to, text, deflt) {
        if (view.composing) return false;
        if (!cellLiteralInput(view.state, from, text)) return false;
        view.dispatch(deflt ? deflt() : view.state.tr.insertText(text, from, to));
        return true;
      },
      transformPasted(slice, view) {
        if (dropping.has(view) || view.dragging) return slice;
        const sel = view.state.selection;
        const inTable = sel instanceof CellSelection || headCell(view.state) !== null;
        if (!inTable) return slice;
        if (isCellSlice(slice)) return flattenCells(slice, view.state.schema);
        return flattenSlice(slice, view.state.schema);
      },
      handlePaste(view, _event, slice) {
        if (!slice.size) return false;
        if (headCell(view.state) === null || view.state.selection instanceof CellSelection)
          return false;
        const single =
          slice.openStart === 0 && slice.openEnd === 0 && slice.content.childCount === 1
            ? slice.content.firstChild
            : null;
        const tr = single
          ? view.state.tr.replaceSelectionWith(single, false)
          : view.state.tr.replaceSelection(slice);
        view.dispatch(tr.scrollIntoView().setMeta("paste", true).setMeta("uiEvent", "paste"));
        return true;
      },
      handleDOMEvents: {
        drop(view) {
          dropping.add(view);
          queueMicrotask(() => dropping.delete(view));
          return false;
        },
      },
      handleDrop(view, event, slice, moved) {
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
        if (!at) return false;
        const { state } = view;
        if (cellDepth(state.doc.resolve(at.pos)) < 0) return false;
        if (isCellSlice(slice)) return true;
        if (moved && at.pos >= state.selection.from && at.pos <= state.selection.to) return false;
        const flat = flattenSlice(slice, state.schema);
        const insertPos = dropPoint(state.doc, at.pos, flat) ?? at.pos;
        const tr = state.tr;
        if (moved) {
          const node = (
            view.dragging as {
              node?: {
                replace(tr: Transaction): void;
              };
            } | null
          )?.node;
          if (node) node.replace(tr);
          else tr.deleteSelection();
        }
        if (tr.mapping.mapResult(insertPos).deleted) return false;
        const pos = tr.mapping.map(insertPos);
        if (cellDepth(tr.doc.resolve(pos)) < 0) return false;
        tr.replaceRange(pos, pos, flat);
        const end = tr.mapping.map(insertPos, 1);
        tr.setSelection(TextSelection.between(tr.doc.resolve(pos), tr.doc.resolve(Math.max(pos, end))));
        event.preventDefault();
        view.focus();
        view.dispatch(tr.setMeta("uiEvent", "drop"));
        return true;
      },
    },
  });
}
function touchedRanges(trs: readonly Transaction[]): [number, number][] {
  const ranges: [number, number][] = [];
  for (const tr of trs) {
    if (!tr.docChanged) continue;
    for (let i = 0; i < ranges.length; i += 1) {
      const [from, to] = ranges[i]!;
      ranges[i] = [tr.mapping.map(from, -1), tr.mapping.map(to, 1)];
    }
    tr.mapping.maps.forEach((map, k) => {
      map.forEach((_oldFrom, _oldTo, newFrom, newTo) => {
        const rest = tr.mapping.slice(k + 1);
        ranges.push([rest.map(newFrom, -1), rest.map(newTo, 1)]);
      });
    });
  }
  return ranges;
}
export function normalizeTables(trs: readonly Transaction[], state: EditorState): Transaction | null {
  if (!trs.some((tr) => tr.docChanged)) return null;
  const { tableHeader, tableCell } = state.schema.nodes;
  if (!tableHeader || !tableCell) return null;
  const ranges = touchedRanges(trs);
  const edits: {
    pos: number;
    cell: PMNode;
    type: typeof tableCell;
    flatten: boolean;
  }[] = [];
  state.doc.descendants((node, pos) => {
    const end = pos + node.nodeSize;
    if (!ranges.some(([from, to]) => from <= end && to >= pos)) return false;
    if (node.type.spec.tableRole !== "table") return true;
    let rowPos = pos + 1;
    node.forEach((row, _offset, r) => {
      let cellPos = rowPos + 1;
      row.forEach((cell) => {
        const want = r === 0 ? tableHeader : tableCell;
        const retype = cell.type !== want && (cell.type === tableHeader || cell.type === tableCell);
        const flatten = !cellIsLine(cell) && !cellHasImage(cell);
        if (retype || flatten)
          edits.push({ pos: cellPos, cell, type: retype ? want : cell.type, flatten });
        cellPos += cell.nodeSize;
      });
      rowPos += row.nodeSize;
    });
    return false;
  });
  if (!edits.length) return null;
  const tr = state.tr;
  const head = state.selection.head;
  let caret: {
    pos: number;
    step: number;
  } | null = null;
  for (const edit of edits.reverse()) {
    if (edit.flatten) {
      const line = cellLine(edit.cell, state.schema);
      const replaced = edit.type.create(edit.cell.attrs, line, edit.cell.marks);
      const inside = head > edit.pos && head < edit.pos + edit.cell.nodeSize;
      tr.replaceWith(edit.pos, edit.pos + edit.cell.nodeSize, replaced);
      if (inside) caret = { pos: edit.pos + 1 + line.nodeSize - 1, step: tr.steps.length };
    } else {
      tr.setNodeMarkup(edit.pos, edit.type, edit.cell.attrs, edit.cell.marks);
    }
  }
  if (caret && !(state.selection instanceof CellSelection)) {
    const at = tr.mapping.slice(caret.step).map(caret.pos);
    tr.setSelection(TextSelection.create(tr.doc, at));
  }
  return tr;
}
export function tableShapePlugin(): Plugin {
  return new Plugin({
    key: new PluginKey("tableShape"),
    appendTransaction: (trs, _oldState, state) => normalizeTables(trs, state),
  });
}
export function afterOutermostTable(state: EditorState, pos: number): number | null {
  const $pos = state.doc.resolve(pos);
  for (let d = 1; d <= $pos.depth; d += 1) {
    if ($pos.node(d).type.spec.tableRole === "table") return $pos.after(d);
  }
  return null;
}
export function seatOutsideTables(doc: PMNode, seat: number): number {
  const $seat = doc.resolve(seat);
  for (let d = 1; d <= $seat.depth; d += 1) {
    if ($seat.node(d).type.spec.tableRole === "table") return $seat.after(d);
  }
  return seat;
}
