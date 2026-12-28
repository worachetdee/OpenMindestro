export type ColKind = "text" | "number" | "quantity" | "money" | "date";
export interface ColSpec {
  kind: ColKind;
  symbol: string;
  places: number;
  width: number;
}
const KINDS: ColKind[] = ["text", "number", "quantity", "money", "date"];
export const MAX_PLACES = 4;
export const KIND_FLOOR: Record<ColKind, number> = {
  text: 120,
  number: 68,
  quantity: 68,
  money: 96,
  date: 100,
};
export const STEP_RESERVE = 34;
export const DEFAULT_SPEC: ColSpec = {
  kind: "text",
  symbol: "",
  places: 0,
  width: 0,
};
const COL_LINE = /^\s*<!--\s*cols:\s*(.+?)\s*-->\s*$/;
function parseSpec(word: string): ColSpec {
  const parts = word.trim().split(":");
  const name = parts.shift() ?? "";
  const kind = KINDS.includes(name as ColKind) ? (name as ColKind) : "text";
  let width = 0;
  const positional: string[] = [];
  for (const part of parts) {
    const named = /^w=(\d+(?:\.\d+)?)$/.exec(part);
    if (named) width = Math.min(95, Math.max(0, Number(named[1]) || 0));
    else positional.push(part);
  }
  const [symbol = "", places = ""] = positional;
  return {
    kind,
    symbol: kind === "money" ? symbol : "",
    places: kind === "money" ? Math.min(MAX_PLACES, Math.max(0, Number(places) || 0)) : 0,
    width,
  };
}
function writeSpec(spec: ColSpec): string {
  const head = spec.kind === "money" ? `money:${spec.symbol}:${spec.places}` : spec.kind;
  return spec.width > 0 ? `${head}:w=${Math.round(spec.width * 10) / 10}` : head;
}
export function parseColLine(line: string): ColSpec[] | null {
  const hit = COL_LINE.exec(line);
  if (!hit?.[1]) return null;
  return hit[1].split(",").map(parseSpec);
}
export function colLine(specs: ColSpec[]): string {
  return `<!-- cols: ${specs.map(writeSpec).join(", ")} -->`;
}
export function specsWorthKeeping(specs: ColSpec[] | null): boolean {
  return Boolean(specs?.some((s) => s.kind !== "text" || s.width > 0));
}
export function readColLines(md: string): {
  specs: (ColSpec[] | null)[];
  lines: number[];
} {
  const specs: (ColSpec[] | null)[] = [];
  const lines: number[] = [];
  const rows = md.split("\n");
  let inTable = false;
  let pending: ColSpec[] | null = null;
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i] ?? "";
    const isPipe = row.trim().startsWith("|");
    if (isPipe && !inTable) {
      specs.push(pending);
      pending = null;
    }
    inTable = isPipe;
    if (isPipe) continue;
    const parsed = parseColLine(row);
    if (!parsed) continue;
    let j = i + 1;
    while (j < rows.length && !(rows[j] ?? "").trim()) j += 1;
    if (!(rows[j] ?? "").trim().startsWith("|")) continue;
    pending = parsed;
    lines.push(i);
  }
  return { specs, lines };
}
export function stripColLines(md: string): string {
  const { lines } = readColLines(md);
  if (!lines.length) return md;
  const drop = new Set(lines);
  const rows = md.split("\n");
  const kept: string[] = [];
  for (let i = 0; i < rows.length; i += 1) {
    if (drop.has(i)) continue;
    kept.push(rows[i] ?? "");
  }
  return kept.join("\n");
}
export function encodeColLines(md: string, perTable: (ColSpec[] | null)[]): string {
  if (!perTable.some(specsWorthKeeping)) return stripColLines(md);
  const bare = stripColLines(md);
  const rows = bare.split("\n");
  const out: string[] = [];
  let table = 0;
  let inTable = false;
  for (const row of rows) {
    const isPipe = row.trim().startsWith("|");
    if (isPipe && !inTable) {
      const specs = perTable[table] ?? null;
      table += 1;
      if (specsWorthKeeping(specs) && specs) out.push(colLine(specs));
    }
    inTable = isPipe;
    out.push(row);
  }
  return out.join("\n");
}
export function applyColTypes(
  editor: {
    state: import("@tiptap/pm/state").EditorState;
    view: import("@tiptap/pm/view").EditorView;
  },
  md: string,
): boolean {
  const { specs } = readColLines(md);
  if (!specs.length) return false;
  const { state } = editor;
  const edits: {
    pos: number;
    cols: ColSpec[];
  }[] = [];
  let table = 0;
  state.doc.descendants((node, pos) => {
    if (node.type.name !== "table") return true;
    const want = specs[table] ?? null;
    table += 1;
    if (want) edits.push({ pos, cols: want });
    return false;
  });
  if (!edits.length) return false;
  const tr = state.tr;
  for (const edit of edits) {
    const node = state.doc.nodeAt(edit.pos);
    if (!node) continue;
    tr.setNodeMarkup(edit.pos, undefined, { ...node.attrs, cols: edit.cols });
  }
  tr.setMeta("addToHistory", false);
  editor.view.dispatch(tr);
  return true;
}
