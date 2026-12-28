import { Extension } from "@tiptap/core";
import type { Editor } from "@tiptap/core";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { svgIcon } from "@/lib/blockrail";
import { MAX_PLACES } from "@/lib/coltype";
import type { ColSpec } from "@/lib/coltype";
import { EV } from "@/lib/events";
import { HTML_LANG, readLang, tr } from "@/lib/i18n";
import { EDITOR } from "@/locales/editor";
import type { PixelIconName } from "@/lib/pixelicons";
export function cellNumber(text: string): number | null {
  if (cellPercent(text) !== null) return null;
  const bare = text
    .trim()
    .replace(/[,\s ]/g, "")
    .replace(/^[^\d\-.]+/, "")
    .replace(/[^\d.]+$/, "");
  if (!/^-?\d+(\.\d+)?$/.test(bare)) return null;
  const n = Number(bare);
  return Number.isFinite(n) ? n : null;
}
export function cellPercent(text: string): number | null {
  const bare = text.trim().replace(/[,\s ]/g, "");
  const hit = /^(-?\d+(?:\.\d+)?)%$/.exec(bare);
  if (!hit) return null;
  const n = Number(hit[1]);
  return Number.isFinite(n) ? n : null;
}
export function wroteCents(text: string): boolean {
  return /\.\d/.test(text.replace(/[,\s ]/g, ""));
}
export function formatSum(total: number, cents: boolean): string {
  return new Intl.NumberFormat(HTML_LANG[readLang()], {
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(total);
}
type RowKind = "item" | "rate" | "summary" | "blank";
interface RowRead {
  kind: RowKind;
  rate: number;
  nums: {
    value: number;
    cents: boolean;
  }[];
}
function readRow(row: PMNode, col: number): RowRead {
  const nums: {
    value: number;
    cents: boolean;
  }[] = [];
  let rate = 0;
  let hasRate = false;
  let hasLabel = false;
  for (let c = 0; c < col && c < row.childCount; c++) {
    const text = row.child(c).textContent;
    if (!text.trim()) continue;
    const pct = cellPercent(text);
    if (pct !== null) {
      if (!hasRate) {
        rate = pct;
        hasRate = true;
      }
      continue;
    }
    const n = cellNumber(text);
    if (n !== null) {
      nums.push({ value: n, cents: wroteCents(text) });
      continue;
    }
    hasLabel = true;
  }
  if (hasRate) return { kind: "rate", rate, nums };
  if (nums.length > 0) return { kind: "item", rate: 0, nums };
  if (hasLabel) return { kind: "summary", rate: 0, nums };
  return { kind: "blank", rate: 0, nums };
}
interface Amount {
  value: number;
  cents: boolean;
  from: RowKind;
  at: number;
}
function amountsAbove(table: PMNode, rowIndex: number, col: number): Amount[] {
  const out: Amount[] = [];
  for (let r = 0; r < rowIndex; r++) {
    const row = table.child(r);
    if (col >= row.childCount) continue;
    const text = row.child(col).textContent;
    const value = cellNumber(text);
    if (value === null) continue;
    out.push({
      value,
      cents: wroteCents(text),
      from: readRow(row, col).kind,
      at: r,
    });
  }
  return out;
}
function totalsColumn(table: PMNode, rowIndex: number): number | null {
  let best = -1;
  for (let r = 0; r < rowIndex; r += 1) {
    const row = table.child(r);
    for (let c = 0; c < row.childCount; c += 1) {
      if (c > best && cellNumber(row.child(c).textContent) !== null) best = c;
    }
  }
  return best >= 0 ? best : null;
}
export function declaredCols(table: PMNode): ColSpec[] | null {
  const cols = table.attrs.cols as ColSpec[] | null | undefined;
  return Array.isArray(cols) && cols.length ? cols : null;
}
export function moneyColumns(table: PMNode): number[] {
  const declared = declaredCols(table);
  if (declared) {
    const out: number[] = [];
    declared.forEach((spec, i) => {
      if (spec.kind === "money") out.push(i);
    });
    if (out.length) return out;
  }
  const one = inferredMoneyColumn(table);
  return one === null ? [] : [one];
}
export function moneyColumn(table: PMNode): number | null {
  const declared = declaredCols(table);
  if (declared) {
    const all = moneyColumns(table);
    return all.length ? (all[all.length - 1] ?? null) : null;
  }
  return inferredMoneyColumn(table);
}
function inferredMoneyColumn(table: PMNode): number | null {
  let best = -1;
  for (let r = 0; r < table.childCount; r += 1) {
    const row = table.child(r);
    for (let c = 0; c < row.childCount; c += 1) {
      if (c > best && cellNumber(row.child(c).textContent) !== null) best = c;
    }
  }
  return best >= 0 ? best : null;
}
export function tableDoesMoney(table: PMNode): boolean {
  const declared = declaredCols(table);
  if (declared?.some((c) => c.kind === "money")) return true;
  if (moneyColumn(table) === null) return false;
  const money = moneyColumn(table) ?? 0;
  for (let r = 0; r < table.childCount; r += 1) {
    const row = table.child(r);
    if (row.firstChild?.type.name === "tableHeader") continue;
    const kind = readRow(row, money).kind;
    if (kind === "summary" || kind === "rate") return true;
  }
  return false;
}
function factorsOf(
  row: PMNode,
  money: number,
  skip: number,
): {
  value: number;
  cents: boolean;
  at: number;
}[] {
  const out: {
    value: number;
    cents: boolean;
    at: number;
  }[] = [];
  for (let c = 0; c < money && c < row.childCount; c += 1) {
    if (c === skip) continue;
    const text = row.child(c).textContent;
    const n = cellNumber(text);
    if (n !== null) out.push({ value: n, cents: wroteCents(text), at: c });
  }
  return out;
}
export function rowClaim(
  table: PMNode,
  rowIndex: number,
): {
  product: number;
  amount: number;
  money: number;
} | null {
  const money = moneyColumn(table);
  if (money === null) return null;
  const row = table.child(rowIndex);
  if (money >= row.childCount) return null;
  const amount = cellNumber(row.child(money).textContent);
  if (amount === null) return null;
  const factors = factorsOf(row, money, -1);
  if (factors.length !== 2) return null;
  const a = factors[0];
  const b = factors[1];
  if (!a || !b) return null;
  return { product: a.value * b.value, amount, money };
}
const add = (list: Amount[]) => list.reduce((sum, a) => sum + a.value, 0);
const anyCents = (list: Amount[]) => list.some((a) => a.cents || !Number.isInteger(a.value));
function columnDress(table: PMNode): {
  symbol: string;
  places: number;
} {
  const declared = declaredCols(table);
  if (declared) {
    const money = declared.filter((c) => c.kind === "money");
    const first = money[0];
    if (first) {
      return {
        symbol: first.symbol,
        places: money.reduce((most, c) => Math.max(most, c.places), 0),
      };
    }
  }
  const cells = moneyCells(table, 0);
  return {
    symbol: cells.map((c) => symbolOf(c.text)).find(Boolean) ?? "",
    places: cells.reduce((most, c) => Math.max(most, decimalsOf(c.text)), 0),
  };
}
export function readCellAnswer(table: PMNode, rowIndex: number, col: number): string | null {
  const row = readRow(table.child(rowIndex), col);
  const above = amountsAbove(table, rowIndex, col);
  if (row.kind === "blank") return null;
  if (row.kind === "item") {
    const [a, b] = row.nums;
    if (row.nums.length !== 2 || !a || !b) return null;
    const product = a.value * b.value;
    const cents = a.cents || b.cents || !Number.isInteger(product);
    const worn = columnDress(table);
    return dress(product, worn.symbol, Math.max(worn.places, cents ? 2 : 0));
  }
  if (col !== totalsColumn(table, rowIndex)) return null;
  if (row.kind === "rate") {
    const items = above.filter((a) => a.from === "item");
    if (!items.length) return null;
    const value = (add(items) * row.rate) / 100;
    const cents = anyCents(items) || !Number.isInteger(value);
    const worn = columnDress(table);
    return dress(value, worn.symbol, Math.max(worn.places, cents ? 2 : 0));
  }
  const counted = above.filter((a) => {
    if (a.from !== "summary") return true;
    const itemsAboveIt = add(above.filter((x) => x.from === "item" && x.at < a.at));
    return Math.abs(a.value - itemsAboveIt) > 0.005;
  });
  if (!counted.length) return null;
  const value = add(counted);
  const cents = anyCents(counted) || !Number.isInteger(value);
  const worn = columnDress(table);
  return dress(value, worn.symbol, Math.max(worn.places, cents ? 2 : 0));
}
function locate(view: EditorView) {
  const { $from } = view.state.selection;
  let cellDepth = -1;
  for (let d = $from.depth; d > 0; d--) {
    if (/^(tableCell|tableHeader)$/.test($from.node(d).type.name)) {
      cellDepth = d;
      break;
    }
  }
  if (cellDepth < 1) return null;
  const rowDepth = cellDepth - 1;
  const tableDepth = rowDepth - 1;
  if (tableDepth < 0) return null;
  const table = $from.node(tableDepth);
  if (table.type.name !== "table") return null;
  return {
    table,
    tablePos: $from.before(tableDepth),
    cell: $from.node(cellDepth),
    cellPos: $from.before(cellDepth),
    col: $from.index(rowDepth),
    rowIndex: $from.index(tableDepth),
  };
}
export function recalcTable(editor: Editor): boolean {
  const view = editor.view;
  const at = locate(view);
  if (!at) return false;
  const { state } = view;
  const paragraph = state.schema.nodes.paragraph;
  if (!paragraph) return false;
  let tr = state.tr;
  let wrote = false;
  const marks: {
    pos: number;
    since: number;
  }[] = [];
  for (let guard = 0; guard < 200; guard += 1) {
    const table = tr.doc.nodeAt(at.tablePos);
    if (!table || table.type.name !== "table") break;
    let edited = false;
    let rowOffset = 0;
    rows: for (let r = 0; r < table.childCount; r += 1) {
      const row = table.child(r);
      let cellOffset = 0;
      for (let c = 0; c < row.childCount; c += 1) {
        const cell = row.child(c);
        const cellStart = at.tablePos + 1 + rowOffset + 1 + cellOffset;
        cellOffset += cell.nodeSize;
        const answer = readCellAnswer(table, r, c);
        if (answer === null || answer === cell.textContent.trim()) continue;
        tr = tr.replaceWith(
          cellStart + 1,
          cellStart + cell.nodeSize - 1,
          paragraph.create(null, state.schema.text(answer)),
        );
        marks.push({ pos: cellStart, since: tr.steps.length });
        edited = true;
        wrote = true;
        break rows;
      }
      rowOffset += row.nodeSize;
    }
    if (!edited) break;
  }
  if (!wrote) return false;
  const settled = marks.map((m) => tr.mapping.slice(m.since).map(m.pos));
  view.dispatch(tr.setMeta(mathKey, { type: "flash", cells: settled }));
  return true;
}
export function maintainedAnswer(table: PMNode, rowIndex: number, col: number): string | null {
  if (col !== moneyColumn(table)) return null;
  const kind = readRow(table.child(rowIndex), col).kind;
  if (kind !== "rate" && kind !== "summary") return null;
  return readCellAnswer(table, rowIndex, col);
}
export function contradictions(doc: PMNode): number[] {
  const out: number[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== "table") return true;
    if (!tableDoesMoney(node)) return false;
    let rowOffset = 0;
    for (let r = 0; r < node.childCount; r += 1) {
      const row = node.child(r);
      const claim = rowClaim(node, r);
      if (claim && Math.abs(claim.product - claim.amount) > 0.005) {
        let cellOffset = 0;
        for (let c = 0; c < row.childCount; c += 1) {
          if (c === claim.money) {
            out.push(pos + 1 + rowOffset + 1 + cellOffset);
            break;
          }
          cellOffset += row.child(c).nodeSize;
        }
      }
      rowOffset += row.nodeSize;
    }
    return false;
  });
  return out;
}
function factorSignatures(doc: PMNode): Map<string, string> {
  const out = new Map<string, string>();
  let table = 0;
  doc.descendants((node) => {
    if (node.type.name !== "table") return true;
    const money = moneyColumn(node);
    for (let r = 0; r < node.childCount; r += 1) {
      const row = node.child(r);
      const parts: string[] = [];
      for (let c = 0; c < row.childCount; c += 1) {
        if (money !== null && c >= money) break;
        parts.push(row.child(c).textContent.trim());
      }
      out.set(`${table}:${r}`, parts.join("\u0000"));
    }
    table += 1;
    return false;
  });
  return out;
}
const mathKey = new PluginKey("tablemath");
function step(view: EditorView, cellPos: number): HTMLElement {
  const box = document.createElement("span");
  box.className = "qty-step";
  box.setAttribute("data-qty-step", "");
  box.contentEditable = "false";
  for (const [dir, glyph] of [
    [1, "chevronUp"],
    [-1, "chevronDown"],
  ] as [number, PixelIconName][]) {
    const b = document.createElement("button");
    b.type = "button";
    b.tabIndex = -1;
    b.appendChild(svgIcon(glyph, 14));
    b.setAttribute("data-qty-step-dir", dir > 0 ? "up" : "down");
    b.addEventListener("mousedown", (event) => {
      event.preventDefault();
      const $cell = view.state.doc.resolve(cellPos + 2);
      view.dispatch(view.state.tr.setSelection(TextSelection.near($cell)));
      const editorLike = { view, state: view.state } as unknown as Editor;
      stepQuantity(editorLike, dir);
    });
    box.appendChild(b);
  }
  return box;
}
const KIND_WORD: Record<string, keyof typeof EDITOR> = {
  text: "colText",
  number: "colNumber",
  quantity: "colQuantity",
  money: "colMoney",
  date: "colDate",
};
function caretColumn(table: PMNode, tablePos: number, at: number): number | null {
  if (at <= tablePos || at >= tablePos + table.nodeSize) return null;
  let rowOffset = 0;
  for (let r = 0; r < table.childCount; r += 1) {
    const row = table.child(r);
    let cellOffset = 0;
    for (let c = 0; c < row.childCount; c += 1) {
      const cell = row.child(c);
      const start = tablePos + 1 + rowOffset + 1 + cellOffset;
      if (at > start && at < start + cell.nodeSize) return c;
      cellOffset += cell.nodeSize;
    }
    rowOffset += row.nodeSize;
  }
  return null;
}
function colTag(kind: string | null, tablePos: number, col: number, columns: number): HTMLElement {
  const box = document.createElement("span");
  box.className = "col-tag";
  box.setAttribute("data-col-tag", kind ?? "none");
  box.contentEditable = "false";
  const word = document.createElement("span");
  const key = kind ? KIND_WORD[kind] : undefined;
  word.textContent = key ? tr(EDITOR[key]!, readLang()) : tr(EDITOR.colTypePick!, readLang());
  if (!kind) word.className = "col-tag-ask";
  box.appendChild(word);
  box.appendChild(svgIcon("chevronDown", 10));
  box.addEventListener("mousedown", (event) => {
    event.preventDefault();
    event.stopPropagation();
    const seat = box.getBoundingClientRect();
    window.dispatchEvent(
      new CustomEvent(EV.colKind, {
        detail: { tablePos, col, columns, x: seat.left, y: seat.bottom + 4 },
      }),
    );
  });
  return box;
}
export const TableMath = Extension.create({
  name: "tableMath",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: mathKey,
        state: {
          init: () => [] as number[],
          apply(tr, value: number[]) {
            const meta = tr.getMeta(mathKey) as
              | {
                  type: "flash";
                  cells: number[];
                }
              | {
                  type: "clear";
                }
              | undefined;
            if (meta?.type === "flash") return meta.cells;
            if (meta?.type === "clear") return [];
            if (!value.length) return value;
            return value.map((pos) => tr.mapping.map(pos));
          },
        },
        props: {
          decorations(state) {
            const found: Decoration[] = [];
            for (const pos of contradictions(state.doc)) {
              const node = state.doc.nodeAt(pos);
              if (!node || !/^(tableCell|tableHeader)$/.test(node.type.name)) continue;
              found.push(
                Decoration.node(pos, pos + node.nodeSize, {
                  class: "cell-wrong",
                }),
              );
            }
            state.doc.descendants((node, pos) => {
              if (node.type.name !== "table") return true;
              const counts = quantityColumns(node);
              const spoken = declaredCols(node);
              const atCol = caretColumn(node, pos, state.selection.from);
              if (!counts.length && !spoken && atCol === null) return false;
              let rowOffset = 0;
              for (let r = 0; r < node.childCount; r += 1) {
                const row = node.child(r);
                const isHead = row.firstChild?.type.name === "tableHeader";
                let cellOffset = 0;
                for (let c = 0; c < row.childCount; c += 1) {
                  const cellNode = row.child(c);
                  const kind = spoken?.[c]?.kind;
                  if (kind && kind !== "text") {
                    const cellStart = pos + 1 + rowOffset + 1 + cellOffset;
                    found.push(
                      Decoration.node(cellStart, cellStart + cellNode.nodeSize, {
                        class: `cell-${kind}`,
                      }),
                    );
                  }
                  if (isHead) {
                    if (c === atCol) {
                      const cellStart = pos + 1 + rowOffset + 1 + cellOffset;
                      found.push(
                        Decoration.node(cellStart, cellStart + cellNode.nodeSize, {
                          class: "cell-tagged",
                        }),
                        Decoration.widget(
                          cellStart + cellNode.nodeSize - 1,
                          () => colTag(kind ?? null, pos, c, row.childCount),
                          {
                            side: 1,
                            key: `coltag-${cellStart}-${kind ?? "ask"}`,
                          },
                        ),
                      );
                    }
                    cellOffset += cellNode.nodeSize;
                    continue;
                  }
                  if (counts.includes(c) && cellNode.textContent.trim()) {
                    const cellStart = pos + 1 + rowOffset + 1 + cellOffset;
                    const at = state.selection.from;
                    if (at > cellStart && at < cellStart + cellNode.nodeSize) {
                      found.push(
                        Decoration.node(cellStart, cellStart + cellNode.nodeSize, {
                          class: "cell-caret",
                        }),
                      );
                    }
                    found.push(
                      Decoration.widget(
                        cellStart + cellNode.nodeSize - 1,
                        (view) => step(view, cellStart),
                        { side: 1, key: `qty-${cellStart}` },
                      ),
                    );
                  }
                  cellOffset += cellNode.nodeSize;
                }
                rowOffset += row.nodeSize;
              }
              return false;
            });
            const cells = (mathKey.getState(state) as number[] | undefined) ?? [];
            for (const pos of cells) {
              const node = state.doc.nodeAt(pos);
              if (!node || !/^(tableCell|tableHeader)$/.test(node.type.name)) continue;
              found.push(
                Decoration.node(pos, pos + node.nodeSize, {
                  class: "cell-settle",
                }),
              );
            }
            return found.length ? DecorationSet.create(state.doc, found) : DecorationSet.empty;
          },
        },
        appendTransaction(trs, _oldState, newState) {
          if (!trs.some((t) => t.docChanged)) return null;
          const paragraph = newState.schema.nodes.paragraph;
          if (!paragraph) return null;
          const before = factorSignatures(_oldState.doc);
          const after = factorSignatures(newState.doc);
          const moved = new Set<string>();
          for (const [key, sig] of after) {
            if (before.get(key) !== sig) moved.add(key);
          }
          let tr = newState.tr;
          let wrote = false;
          const marks: {
            pos: number;
            since: number;
          }[] = [];
          for (let guard = 0; guard < 200; guard += 1) {
            const caret = tr.mapping.map(newState.selection.from);
            const found: {
              from: number;
              to: number;
              text: string;
            }[] = [];
            let tableIndex = -1;
            tr.doc.descendants((node, pos) => {
              if (found.length) return false;
              if (node.type.name !== "table") return true;
              tableIndex += 1;
              if (!tableDoesMoney(node)) return false;
              const money = moneyColumn(node);
              let rowOffset = 0;
              for (let r = 0; r < node.childCount && !found.length; r += 1) {
                const row = node.child(r);
                let cellOffset = 0;
                for (let c = 0; c < row.childCount && !found.length; c += 1) {
                  const cell = row.child(c);
                  const cellStart = pos + 1 + rowOffset + 1 + cellOffset;
                  cellOffset += cell.nodeSize;
                  const text = cell.textContent.trim();
                  if (!text) continue;
                  if (caret > cellStart && caret < cellStart + cell.nodeSize) continue;
                  const inputsMoved = c === money && moved.has(`${tableIndex}:${r}`);
                  const answer = inputsMoved
                    ? readCellAnswer(node, r, c)
                    : maintainedAnswer(node, r, c);
                  if (answer === null || answer === text) continue;
                  found.push({
                    from: cellStart + 1,
                    to: cellStart + cell.nodeSize - 1,
                    text: answer,
                  });
                }
                rowOffset += row.nodeSize;
              }
              return false;
            });
            const edit = found[0];
            if (!edit) break;
            tr = tr.replaceWith(
              edit.from,
              edit.to,
              paragraph.create(null, newState.schema.text(edit.text)),
            );
            marks.push({ pos: edit.from - 1, since: tr.steps.length });
            wrote = true;
          }
          if (!wrote) return null;
          const settled = marks.map((m) => tr.mapping.slice(m.since).map(m.pos));
          return tr.setMeta(mathKey, { type: "flash", cells: settled });
        },
        view() {
          let timer: ReturnType<typeof setTimeout> | null = null;
          let wasIn: {
            pos: number;
            text: string;
            col: number;
          } | null = null;
          return {
            update(view) {
              const here = (() => {
                if (!view.hasFocus()) return null;
                const at = locate(view);
                if (!at) return null;
                if (!tableDoesMoney(at.table)) return null;
                if (!moneyColumns(at.table).includes(at.col)) return null;
                return { pos: at.cellPos, text: at.cell.textContent, col: at.col };
              })();
              const left = wasIn;
              wasIn = here;
              if (left && left.pos !== here?.pos && left.text.trim()) {
                const cell = view.state.doc.nodeAt(left.pos);
                const value = cellNumber(left.text);
                if (cell && value !== null) {
                  const table = (() => {
                    const $at = view.state.doc.resolve(left.pos);
                    for (let d = $at.depth; d > 0; d -= 1) {
                      if ($at.node(d).type.name === "table") return $at.node(d);
                    }
                    return null;
                  })();
                  if (table) {
                    const spec = declaredCols(table)?.[left.col];
                    const others = moneyCells(table, 0)
                      .map((c) => c.text)
                      .filter((t) => t.trim() !== left.text.trim());
                    const symbol =
                      spec?.kind === "money"
                        ? spec.symbol
                        : (others.map((t) => symbolOf(t)).find(Boolean) ?? symbolOf(left.text));
                    const places =
                      spec?.kind === "money"
                        ? spec.places
                        : Math.max(
                            decimalsOf(left.text),
                            others.reduce((m, t) => Math.max(m, decimalsOf(t)), 0),
                          );
                    const text = dress(value, symbol, places);
                    if (text !== left.text.trim()) {
                      const paragraph = view.state.schema.nodes.paragraph;
                      if (paragraph) {
                        view.dispatch(
                          view.state.tr.replaceWith(
                            left.pos + 1,
                            left.pos + cell.nodeSize - 1,
                            paragraph.create(null, view.state.schema.text(text)),
                          ),
                        );
                      }
                    }
                  }
                }
              }
              const cells = mathKey.getState(view.state) as number[];
              if (!cells.length || timer) return;
              timer = setTimeout(() => {
                timer = null;
                view.dispatch(
                  view.state.tr.setMeta(mathKey, { type: "clear" }).setMeta("addToHistory", false),
                );
              }, 950);
            },
            destroy() {
              if (timer) clearTimeout(timer);
            },
          };
        },
      }),
    ];
  },
});
export const CURRENCIES = ["", "฿", "$", "€", "£", "¥"] as const;
function symbolOf(text: string): string {
  const hit = /^\s*([^\d\s.,-]+)/.exec(text.trim());
  return hit?.[1] ?? "";
}
function decimalsOf(text: string): number {
  const hit = /\.(\d+)/.exec(text.replace(/[,\s ]/g, ""));
  return Math.min(MAX_PLACES, hit?.[1]?.length ?? 0);
}
function moneyCells(
  table: PMNode,
  tablePos: number,
): {
  pos: number;
  node: PMNode;
  text: string;
}[] {
  const money = moneyColumns(table);
  const out: {
    pos: number;
    node: PMNode;
    text: string;
  }[] = [];
  if (!money.length) return out;
  let rowOffset = 0;
  for (let r = 0; r < table.childCount; r += 1) {
    const row = table.child(r);
    if (row.firstChild?.type.name === "tableHeader") {
      rowOffset += row.nodeSize;
      continue;
    }
    let cellOffset = 0;
    for (let c = 0; c < row.childCount; c += 1) {
      const cellNode = row.child(c);
      if (money.includes(c) && cellNode.textContent.trim()) {
        out.push({
          pos: tablePos + 1 + rowOffset + 1 + cellOffset,
          node: cellNode,
          text: cellNode.textContent,
        });
      }
      cellOffset += cellNode.nodeSize;
    }
    rowOffset += row.nodeSize;
  }
  return out;
}
export function dress(value: number, symbol: string, places: number): string {
  const body = new Intl.NumberFormat(HTML_LANG[readLang()], {
    minimumFractionDigits: places,
    maximumFractionDigits: places,
  }).format(value);
  return symbol ? `${symbol}${body}` : body;
}
function restyle(
  editor: Editor,
  next: (current: { symbol: string; places: number }) => {
    symbol: string;
    places: number;
  },
): boolean {
  const view = editor.view;
  const at = locate(view);
  if (!at) return false;
  const cells = moneyCells(at.table, at.tablePos);
  if (!cells.length) return false;
  const symbol = cells.map((c) => symbolOf(c.text)).find(Boolean) ?? "";
  const places = cells.reduce((most, c) => Math.max(most, decimalsOf(c.text)), 0);
  const want = next({ symbol, places });
  const { state } = view;
  const paragraph = state.schema.nodes.paragraph;
  if (!paragraph) return false;
  let tr = state.tr;
  let wrote = false;
  for (const cell of [...cells].reverse()) {
    const value = cellNumber(cell.text);
    if (value === null) continue;
    const text = dress(value, want.symbol, want.places);
    if (text === cell.text.trim()) continue;
    tr = tr.replaceWith(
      cell.pos + 1,
      cell.pos + cell.node.nodeSize - 1,
      paragraph.create(null, state.schema.text(text)),
    );
    wrote = true;
  }
  if (!wrote) return false;
  view.dispatch(tr);
  return true;
}
export function cycleCurrency(editor: Editor): boolean {
  const at = locate(editor.view);
  const table = at?.table;
  const now = table ? tableSymbol(table) : "";
  const seat = CURRENCIES.indexOf(now as (typeof CURRENCIES)[number]);
  const nextSymbol = CURRENCIES[(seat < 0 ? 0 : seat + 1) % CURRENCIES.length] ?? "";
  const declared = table ? declaredCols(table) : null;
  if (at && table && declared) {
    const cols = declared.map((spec) =>
      spec.kind === "money" ? { ...spec, symbol: nextSymbol } : spec,
    );
    editor.view.dispatch(
      editor.state.tr.setNodeMarkup(at.tablePos, undefined, {
        ...table.attrs,
        cols,
      }),
    );
    return redressTable(editor, at.tablePos);
  }
  return restyle(editor, ({ places }) => ({ symbol: nextSymbol, places }));
}
export function stepDecimals(editor: Editor, delta: number): boolean {
  return restyle(editor, ({ symbol, places }) => ({
    symbol,
    places: Math.min(MAX_PLACES, Math.max(0, places + delta)),
  }));
}
export function tableSymbol(table: PMNode): string {
  const declared = declaredCols(table);
  const spoken = declared?.find((c) => c.kind === "money" && c.symbol)?.symbol;
  if (spoken) return spoken;
  return (
    moneyCells(table, 0)
      .map((c) => symbolOf(c.text))
      .find(Boolean) ?? ""
  );
}
export function redressTable(editor: Editor, tablePos: number): boolean {
  const view = editor.view;
  const { state } = view;
  const table = state.doc.nodeAt(tablePos);
  if (!table || table.type.name !== "table") return false;
  const declared = declaredCols(table);
  if (!declared) return false;
  const paragraph = state.schema.nodes.paragraph;
  if (!paragraph) return false;
  const edits: {
    pos: number;
    text: string;
  }[] = [];
  let rowOffset = 0;
  for (let r = 0; r < table.childCount; r += 1) {
    const row = table.child(r);
    if (row.firstChild?.type.name === "tableHeader") {
      rowOffset += row.nodeSize;
      continue;
    }
    let cellOffset = 0;
    for (let c = 0; c < row.childCount; c += 1) {
      const cellNode = row.child(c);
      const spec = declared[c];
      const text = cellNode.textContent;
      if (spec?.kind === "money" && text.trim()) {
        const value = cellNumber(text);
        const want = value === null ? null : dress(value, spec.symbol, spec.places);
        if (want !== null && want !== text.trim()) {
          edits.push({
            pos: tablePos + 1 + rowOffset + 1 + cellOffset,
            text: want,
          });
        }
      }
      cellOffset += cellNode.nodeSize;
    }
    rowOffset += row.nodeSize;
  }
  if (!edits.length) return false;
  let tr = state.tr;
  for (const edit of edits.reverse()) {
    const cellNode = tr.doc.nodeAt(edit.pos);
    if (!cellNode) continue;
    tr = tr.replaceWith(
      edit.pos + 1,
      edit.pos + cellNode.nodeSize - 1,
      paragraph.create(null, state.schema.text(edit.text)),
    );
  }
  view.dispatch(tr);
  return true;
}
export function stepQuantityKey(view: EditorView, key: string): boolean {
  if (key !== "ArrowUp" && key !== "ArrowDown") return false;
  const at = locate(view);
  if (!at || !quantityColumns(at.table).includes(at.col)) return false;
  const editorLike = { view, state: view.state } as unknown as Editor;
  return stepQuantity(editorLike, key === "ArrowUp" ? 1 : -1);
}
export function quantityColumns(table: PMNode): number[] {
  const declared = declaredCols(table);
  if (!declared) return [];
  const out: number[] = [];
  declared.forEach((spec, i) => {
    if (spec.kind === "quantity") out.push(i);
  });
  return out;
}
export function stepQuantity(editor: Editor, delta: number): boolean {
  const view = editor.view;
  const at = locate(view);
  if (!at) return false;
  if (!quantityColumns(at.table).includes(at.col)) return false;
  const text = at.cell.textContent.trim();
  const now = text ? cellNumber(text) : 0;
  if (now === null) return false;
  const next = Math.max(0, (text ? now : 0) + delta);
  const places = text ? decimalsOf(text) : 0;
  const written = new Intl.NumberFormat(HTML_LANG[readLang()], {
    minimumFractionDigits: places,
    maximumFractionDigits: Math.max(places, 2),
  }).format(next);
  if (written === text) return false;
  const { state } = view;
  const paragraph = state.schema.nodes.paragraph;
  if (!paragraph) return false;
  const tr = state.tr.replaceWith(
    at.cellPos + 1,
    at.cellPos + at.cell.nodeSize - 1,
    paragraph.create(null, state.schema.text(written)),
  );
  tr.setSelection(TextSelection.near(tr.doc.resolve(at.cellPos + 1 + written.length), -1));
  view.dispatch(tr);
  return true;
}
