import { updateColumns } from "@tiptap/extension-table";
import { TableMarkdown } from "@/lib/tablemd";
import { cellGuardPlugin, cellShortcuts, seatOutsideTables, tableShapePlugin } from "@/lib/tablecell";
import { KIND_FLOOR, STEP_RESERVE, type ColSpec } from "@/lib/coltype";
import { fitColumns, sharesOf, shiftShare } from "@/lib/tablewidth";
import { TextSelection } from "@tiptap/pm/state";
import { Fragment, Slice } from "@tiptap/pm/model";
import { dropPoint } from "@tiptap/pm/transform";
import type { Editor } from "@tiptap/core";
import { svgIcon, watchGutter } from "@/lib/blockrail";
import { foldSet, measurable } from "@/lib/onelinebar";
import { readLang, tr } from "@/lib/i18n";
const NOMINAL_TABLE = 640;
const MIN_COL = 40;
import type { PixelIconName } from "@/lib/pixelicons";
import {
  declaredCols,
  cycleCurrency,
  moneyColumns,
  recalcTable,
  stepDecimals,
  tableSymbol,
} from "@/lib/tablesum";
import { TOOL_TIPS } from "@/locales/editor";
function aimAt(editor: Editor, pos: number | undefined): void {
  if (pos === undefined) {
    editor.commands.focus();
    return;
  }
  const { doc, selection } = editor.state;
  const node = doc.nodeAt(pos);
  const inside = node !== null && selection.from > pos && selection.from < pos + node.nodeSize;
  if (!inside) {
    const $near = doc.resolve(Math.min(pos + 3, doc.content.size));
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.near($near)));
  }
  editor.view.focus();
}
const VERBS: {
  hook: string;
  label?: string;
  icon?: PixelIconName;
  title: string;
  divide?: boolean;
  run: (e: Editor) => void;
}[] = [
  { hook: "rowAdd", label: "+r", title: "Add row", run: (e) => e.commands.addRowAfter() },
  { hook: "rowDel", label: "−r", title: "Delete row", run: (e) => e.commands.deleteRow() },
  { hook: "colAdd", label: "+c", title: "Add column", run: (e) => e.commands.addColumnAfter() },
  { hook: "colDel", label: "−c", title: "Delete column", run: (e) => e.commands.deleteColumn() },
  {
    hook: "calc",
    label: "Σ",
    title: "Recalculate the table",
    divide: true,
    run: (e) => {
      recalcTable(e);
    },
  },
  {
    hook: "currency",
    label: "¤",
    title: "Currency",
    run: (e) => {
      cycleCurrency(e);
    },
  },
  {
    hook: "decUp",
    label: ".0+",
    title: "More decimals",
    run: (e) => {
      stepDecimals(e, 1);
    },
  },
  {
    hook: "decDown",
    label: ".0−",
    title: "Fewer decimals",
    run: (e) => {
      stepDecimals(e, -1);
    },
  },
  {
    hook: "tableDel",
    icon: "trash",
    title: "Delete table",
    divide: true,
    run: (e) => e.commands.deleteTable(),
  },
];
const tip = (title: string) => tr(TOOL_TIPS[title] ?? { en: title }, readLang());
export const TableNode = TableMarkdown.extend({
  addKeyboardShortcuts() {
    return { ...this.parent?.(), ...cellShortcuts(this.editor) };
  },
  addProseMirrorPlugins() {
    return [...(this.parent?.() ?? []), cellGuardPlugin(), tableShapePlugin()];
  },
  addAttributes() {
    return {
      ...this.parent?.(),
      cols: {
        default: null as ColSpec[] | null,
        rendered: false,
      },
    };
  },
  addNodeView() {
    return ({ editor, node, getPos }) => {
      const dom = document.createElement("div");
      dom.className = "tablestand blockstand";
      const scroll = document.createElement("div");
      scroll.className = "tablescroll";
      const table = document.createElement("table");
      const colgroup = document.createElement("colgroup");
      const tbody = document.createElement("tbody");
      table.appendChild(colgroup);
      table.appendChild(tbody);
      scroll.appendChild(table);
      let currencyButton: HTMLButtonElement | null = null;
      const fold = document.createElement("div");
      fold.className = "tabletools-fold";
      fold.setAttribute("data-tabletools-fold", "");
      const foldInner = document.createElement("div");
      fold.appendChild(foldInner);
      let currentNode = node;
      let reclamp: () => void = () => {};
      const wearCurrency = () => {
        if (currencyButton) {
          currencyButton.textContent = tableSymbol(currentNode) || "¤";
        }
        const money = moneyColumns(currentNode);
        const at = caretColumn();
        const useful = at !== null && money.includes(at);
        fold.setAttribute("data-open", useful ? "true" : "false");
        if (useful) foldInner.removeAttribute("inert");
        else foldInner.setAttribute("inert", "");
        reclamp();
      };
      const caretColumn = (): number | null => {
        const pos = typeof getPos === "function" ? getPos() : undefined;
        if (pos === undefined) return null;
        const table = editor.state.doc.nodeAt(pos);
        const { $from, from } = editor.state.selection;
        if (!table || from <= pos || from >= pos + table.nodeSize) return null;
        for (let d = $from.depth; d > 0; d -= 1) {
          if (/^(tableCell|tableHeader)$/.test($from.node(d).type.name)) {
            return $from.index(d - 1);
          }
        }
        return null;
      };
      const ruler = document.createElement("canvas").getContext("2d");
      const inkOf = (text: string, font: string): number => {
        if (!ruler || !text) return 0;
        ruler.font = font;
        return ruler.measureText(text).width;
      };
      const inkFloor = (col: number): number => {
        const rows = Array.from(tbody.rows);
        if (!rows.length || !ruler) return 0;
        const sample = (el: HTMLTableCellElement | undefined) => {
          if (!el) return null;
          const cs = getComputedStyle(el);
          return {
            font: `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`,
            pad: parseFloat(cs.paddingLeft || "0") + parseFloat(cs.paddingRight || "0"),
          };
        };
        const head = sample(rows[0]?.cells[col]);
        const body = sample(rows[1]?.cells[col]) ?? head;
        let widest = 0;
        for (let r = 0; r < rows.length; r += 1) {
          const el = rows[r]?.cells[col];
          const style = (r === 0 ? head : body) ?? head;
          if (!el || !style) continue;
          widest = Math.max(widest, inkOf(el.textContent ?? "", style.font) + style.pad);
        }
        return Math.min(400, Math.ceil(widest + 2));
      };
      let colFloors: number[] | null = null;
      const cellMinWidth = (this.options.cellMinWidth as number) ?? 25;
      const paintColumns = (forNode: typeof node) => {
        updateColumns(forNode, colgroup, table, cellMinWidth);
        const cols = Array.from(colgroup.children) as HTMLElement[];
        const spoken = declaredCols(forNode);
        const kindFloors = spoken?.map(
          (c, i) =>
            (KIND_FLOOR[c.kind] ?? KIND_FLOOR.text) +
            (c.kind === "quantity" && i === spoken.length - 1 ? STEP_RESERVE : 0),
        );
        const floors = spoken?.map((c, i) => {
          const kind = kindFloors?.[i] ?? KIND_FLOOR.text;
          if (c.kind === "text" || c.width > 0) return kind;
          return Math.max(kind, inkFloor(i));
        });
        colFloors = kindFloors ?? null;
        const room = scroll.clientWidth || NOMINAL_TABLE;
        const write = (shares: number[]) => {
          const fit = fitColumns(shares, floors ?? shares.map(() => 0), room);
          if (fit.px) {
            fit.px.forEach((w, i) => {
              const col = cols[i];
              if (col) col.style.width = `${Math.round(w)}px`;
            });
            table.style.width = `${Math.round(fit.px.reduce((sum, w) => sum + w, 0))}px`;
            table.style.minWidth = "";
            return;
          }
          (fit.pct ?? shares).forEach((w, i) => {
            const col = cols[i];
            if (col) col.style.width = `${w.toFixed(4)}%`;
          });
          table.style.width = "100%";
          table.style.minWidth = "";
        };
        if (spoken?.some((c) => c.width > 0)) {
          const total = spoken.reduce((sum, c) => sum + (c.width || 0), 0);
          const blanks = spoken.filter((c) => !c.width).length;
          const each = blanks ? Math.max(0, (100 - total) / blanks) : 0;
          write(cols.map((_, i) => spoken[i]?.width || each));
          return;
        }
        let sized = false;
        forNode.firstChild?.forEach((cell) => {
          const w = cell.attrs.colwidth as number[] | null | undefined;
          if (Array.isArray(w) && w[0]) sized = true;
        });
        if (!sized) {
          if (floors) {
            write(cols.map(() => 100 / (cols.length || 1)));
            return;
          }
          cols.forEach((c) => {
            c.style.width = "";
          });
          table.style.width = "100%";
          table.style.minWidth = "";
          return;
        }
        const box = table.getBoundingClientRect().width || NOMINAL_TABLE;
        const set = cols.map((col) => parseFloat(col.style.width) || 0);
        const known = set.reduce((sum, w) => sum + w, 0);
        const blanks = set.filter((w) => !w).length;
        const each = blanks ? Math.max(MIN_COL, (box - known) / blanks) : 0;
        const px = set.map((w) => w || each);
        const total = px.reduce((sum, w) => sum + w, 0);
        if (total > 0 && px.every((w) => w > 0)) {
          write(px.map((w) => (w / total) * 100));
          return;
        }
        table.style.width = "100%";
        table.style.minWidth = "";
      };
      paintColumns(node);
      let lastRoom = -1;
      const roomWatch = new ResizeObserver(() => {
        if (drag) return;
        const room = scroll.clientWidth;
        if (room === lastRoom) return;
        lastRoom = room;
        paintColumns(currentNode);
      });
      roomWatch.observe(scroll);
      const rail = document.createElement("aside");
      rail.className = "tabletools";
      rail.contentEditable = "false";
      rail.setAttribute("data-table-tools", "");
      const cluster = document.createElement("div");
      cluster.className = "tabletools-inner";
      const handle = document.createElement("div");
      handle.className = "tabletools-handle";
      handle.setAttribute("data-drag-handle", "");
      handle.setAttribute("data-bar-pin", "");
      handle.title = tip("Move table");
      handle.appendChild(svgIcon("grip", 14));
      let lifted = false;
      const dropLine = document.createElement("div");
      dropLine.className = "table-drop-line";
      const measureAt = (x: number, y: number) => {
        const chrome: HTMLElement[] = Array.from(editor.view.dom.querySelectorAll(".tabletools"));
        chrome.push(dropLine);
        for (const c of chrome) c.style.visibility = "hidden";
        try {
          return editor.view.posAtCoords({ left: x, top: y });
        } finally {
          for (const c of chrome) c.style.visibility = "";
        }
      };
      const seatAt = (x: number, y: number): number | null => {
        const pos = typeof getPos === "function" ? getPos() : undefined;
        if (pos === undefined) return null;
        const node = editor.state.doc.nodeAt(pos);
        const at = measureAt(x, y);
        if (!node || !at) return null;
        const seat = dropPoint(editor.state.doc, at.pos, new Slice(Fragment.from(node), 0, 0));
        return seat === null ? null : seatOutsideTables(editor.state.doc, seat);
      };
      const showLine = (x: number, y: number) => {
        const seat = seatAt(x, y);
        if (seat === null) {
          dropLine.remove();
          return;
        }
        const coords = editor.view.coordsAtPos(seat);
        const column = editor.view.dom.getBoundingClientRect();
        dropLine.style.left = `${column.left}px`;
        dropLine.style.width = `${column.width}px`;
        dropLine.style.top = `${coords.top - 1}px`;
        if (!dropLine.isConnected) document.body.appendChild(dropLine);
      };
      const setDown = () => {
        lifted = false;
        dom.classList.remove("table-lifting");
        dropLine.remove();
      };
      handle.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        try {
          handle.setPointerCapture(event.pointerId);
        } catch {}
        lifted = true;
        dom.classList.add("table-lifting");
      });
      handle.addEventListener("pointermove", (event) => {
        if (!lifted) return;
        showLine(event.clientX, event.clientY);
      });
      handle.addEventListener("pointerup", (event) => {
        if (!lifted) return;
        setDown();
        const pos = typeof getPos === "function" ? getPos() : undefined;
        if (pos === undefined) return;
        const node = editor.state.doc.nodeAt(pos);
        const at = measureAt(event.clientX, event.clientY);
        if (!node || !at) return;
        const tr = editor.state.tr.delete(pos, pos + node.nodeSize);
        const target = tr.mapping.map(at.pos);
        const seat = dropPoint(tr.doc, target, new Slice(Fragment.from(node), 0, 0));
        if (seat === null) return;
        tr.insert(seatOutsideTables(tr.doc, seat), node);
        editor.view.dispatch(tr);
      });
      handle.addEventListener("pointercancel", setDown);
      cluster.appendChild(handle);
      for (const v of VERBS) {
        if (v.divide) {
          const hr = document.createElement("div");
          hr.className = "tabletools-divide";
          hr.setAttribute("data-bar-div", "");
          cluster.appendChild(hr);
        }
        const b = document.createElement("button");
        b.type = "button";
        if (v.icon) b.appendChild(svgIcon(v.icon, 14));
        else b.textContent = v.label ?? "";
        b.title = tip(v.title);
        b.setAttribute("data-tabletool", v.hook);
        if (v.hook === "currency") {
          currencyButton = b;
          wearCurrency();
          b.addEventListener("click", () => window.setTimeout(wearCurrency, 0));
        }
        const inFold = v.hook === "currency" || v.hook === "decUp" || v.hook === "decDown";
        if (inFold && !fold.isConnected) cluster.appendChild(fold);
        b.addEventListener("mousedown", (event) => {
          event.preventDefault();
          aimAt(editor, typeof getPos === "function" ? getPos() : undefined);
          v.run(editor);
        });
        (inFold ? foldInner : cluster).appendChild(b);
      }
      const more = document.createElement("button");
      more.type = "button";
      more.setAttribute("data-tabletool", "more");
      more.setAttribute("data-bar-pin", "");
      more.setAttribute("aria-expanded", "false");
      more.setAttribute("aria-label", tip("All tools"));
      more.title = tip("All tools");
      more.appendChild(svgIcon("more-v", 14));
      cluster.appendChild(more);
      rail.appendChild(cluster);
      dom.append(scroll, rail);
      let expanded = false;
      const fits = () => !dom.classList.contains("gutterless");
      const clamp = () => {
        const kids = measurable(cluster);
        for (const kid of kids) {
          kid.style.display = "";
          kid.removeAttribute("data-bar-folded");
        }
        if (expanded && fits()) {
          expanded = false;
          rail.removeAttribute("data-bar-expanded");
          more.setAttribute("aria-expanded", "false");
          window.removeEventListener("mousedown", away);
        }
        if (expanded) {
          rail.setAttribute("data-bar-clipped", "true");
          return;
        }
        if (fits()) {
          more.style.display = "none";
          more.setAttribute("data-bar-folded", "");
          rail.setAttribute("data-bar-clipped", "false");
          return;
        }
        const fold = foldSet(kids);
        for (const kid of fold) {
          kid.style.display = "none";
          kid.setAttribute("data-bar-folded", "");
        }
        rail.setAttribute("data-bar-clipped", fold.size ? "true" : "false");
        if (!fold.size) {
          more.style.display = "none";
          more.setAttribute("data-bar-folded", "");
        }
      };
      const shut = () => {
        if (!expanded) return;
        expanded = false;
        rail.removeAttribute("data-bar-expanded");
        more.setAttribute("aria-expanded", "false");
        window.removeEventListener("mousedown", away);
        clamp();
      };
      function away(event: MouseEvent) {
        if (rail.contains(event.target as Node)) return;
        shut();
      }
      more.addEventListener("mousedown", (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (expanded) {
          shut();
          return;
        }
        expanded = true;
        rail.setAttribute("data-bar-expanded", "true");
        more.setAttribute("aria-expanded", "true");
        window.addEventListener("mousedown", away);
        clamp();
      });
      handle.addEventListener("pointerdown", shut);
      reclamp = () => clamp();
      fold.addEventListener("transitionend", () => clamp());
      let lastBar = -1;
      const barWatch = new ResizeObserver(() => {
        const room = dom.clientWidth;
        if (room === lastBar) return;
        lastBar = room;
        clamp();
      });
      barWatch.observe(dom);
      clamp();
      const unwatchGutter = watchGutter(editor, dom);
      const caretWatch = () => {
        const pos = typeof getPos === "function" ? getPos() : undefined;
        if (pos === undefined) return;
        const node = editor.state.doc.nodeAt(pos);
        const { from } = editor.state.selection;
        const inside = node !== null && from > pos && from < pos + node.nodeSize;
        dom.classList.toggle("caret-inside", inside);
        wearCurrency();
      };
      editor.on("selectionUpdate", caretWatch);
      caretWatch();
      let drag: {
        edge: number;
        startX: number;
        shares: number[];
        boxW: number;
        mins: number[];
      } | null = null;
      const edgeAt = (event: PointerEvent): number | null => {
        const head = tbody.rows[0];
        if (!head) return null;
        const cells = Array.from(head.cells);
        for (let i = 0; i < cells.length - 1; i += 1) {
          const box = cells[i]?.getBoundingClientRect();
          if (!box) continue;
          if (Math.abs(event.clientX - box.right) <= 4) return i;
        }
        return null;
      };
      scroll.addEventListener("pointermove", (event) => {
        if (drag) return;
        scroll.style.cursor = edgeAt(event) === null ? "" : "col-resize";
      });
      scroll.addEventListener("pointerdown", (event) => {
        const edge = edgeAt(event);
        if (edge === null) return;
        const head = tbody.rows[0];
        if (!head) return;
        event.preventDefault();
        const boxW = table.getBoundingClientRect().width || 1;
        const declared = declaredCols(currentNode);
        const shares = sharesOf(head.cells.length, declared ? declared.map((c) => c.width) : null);
        drag = {
          edge,
          startX: event.clientX,
          shares,
          boxW,
          mins: (colFloors ?? []).map((f) => (f / boxW) * 100),
        };
        try {
          scroll.setPointerCapture(event.pointerId);
        } catch {}
      });
      scroll.addEventListener("pointermove", (event) => {
        if (!drag) return;
        const delta = ((event.clientX - drag.startX) / drag.boxW) * 100;
        const moved = shiftShare(drag.shares, drag.edge, delta, drag.mins);
        if (!moved) return;
        const cols = Array.from(colgroup.children) as HTMLElement[];
        const left = cols[drag.edge];
        const right = cols[drag.edge + 1];
        if (left) left.style.width = `${moved.left}%`;
        if (right) right.style.width = `${moved.right}%`;
      });
      const endDrag = (event: PointerEvent) => {
        if (!drag) return;
        const delta = ((event.clientX - drag.startX) / drag.boxW) * 100;
        const moved = shiftShare(drag.shares, drag.edge, delta, drag.mins);
        const { edge, shares } = drag;
        drag = null;
        scroll.style.cursor = "";
        if (!moved) return;
        const pos = typeof getPos === "function" ? getPos() : undefined;
        if (pos === undefined) return;
        const table1 = editor.state.doc.nodeAt(pos);
        if (!table1) return;
        const next = shares.map((w, i) => (i === edge ? moved.left : i === edge + 1 ? moved.right : w));
        const was = declaredCols(table1);
        const cols = next.map((w, i) => ({
          ...(was?.[i] ?? { kind: "text" as const, symbol: "", places: 0 }),
          width: Math.round(w * 10) / 10,
        }));
        editor.view.dispatch(
          editor.state.tr.setNodeMarkup(pos, undefined, {
            ...table1.attrs,
            cols,
          }),
        );
      };
      scroll.addEventListener("pointerup", endDrag);
      scroll.addEventListener("pointercancel", endDrag);
      wearCurrency();
      return {
        dom,
        contentDOM: tbody,
        update(next) {
          if (next.type.name !== "table") return false;
          currentNode = next;
          paintColumns(next);
          wearCurrency();
          return true;
        },
        ignoreMutation(mutation) {
          if (mutation.type === "selection") return false;
          return !tbody.contains(mutation.target);
        },
        stopEvent(event) {
          return rail.contains(event.target as Node);
        },
        destroy() {
          editor.off("selectionUpdate", caretWatch);
          unwatchGutter();
          barWatch.disconnect();
          roomWatch.disconnect();
          window.removeEventListener("mousedown", away);
          dropLine.remove();
        },
      };
    };
  },
});
