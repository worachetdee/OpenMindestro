import type { CorpusNote } from "./corpus";
import { exec, execBatch, type BatchStatement } from "./db/client";
import { newId } from "./id";
const LAYOUT = "task_board:v1:columns";
const ASSIGNMENT = "task_board:v1:task:";
export const BOARD_CHANNEL = "om-task-board-v1";
export type TaskColumn = {
  id: string;
  title: string;
};
export type TaskBoard = {
  columns: TaskColumn[];
  positions: ReadonlyMap<string, string>;
  raw: string | null;
};
export const emptyBoard: TaskBoard = { columns: [], positions: new Map(), raw: null };
export function columnTitle(value: string): string {
  return value.replace(/\s+/gu, " ").trim();
}
export function columnKey(value: string): string {
  return columnTitle(value).normalize("NFKC").toLowerCase();
}
export function validColumns(columns: TaskColumn[]) {
  const ids = new Set<string>();
  const names = new Set<string>();
  return columns.every((column) => {
    if (
      !column ||
      typeof column.id !== "string" ||
      !/^lane-[a-zA-Z0-9-]+$/.test(column.id) ||
      typeof column.title !== "string" ||
      ids.has(column.id)
    )
      return false;
    const name = columnKey(column.title);
    if (!name || names.has(name) || /[\u0000-\u001f\u007f]/.test(column.title)) return false;
    ids.add(column.id);
    names.add(name);
    return true;
  });
}
export function columnFor(note: Pick<CorpusNote, "id" | "task_status">, board: TaskBoard): string {
  if (note.task_status === "done") return "done";
  return board.positions.get(note.id) ?? "open";
}
export async function readTaskBoard(): Promise<TaskBoard> {
  const rows = await exec<{
    key: string;
    value: string;
  }>("SELECT key,value FROM _meta WHERE key=? OR key GLOB ?", [LAYOUT, ASSIGNMENT + "*"]);
  const raw = rows.find((row) => row.key === LAYOUT)?.value ?? null;
  const columns: TaskColumn[] = raw === null ? [] : JSON.parse(raw);
  if (!Array.isArray(columns) || !validColumns(columns)) throw new Error("Invalid task column layout");
  const ids = new Set(columns.map((column) => column.id));
  const positions = new Map<string, string>();
  for (const row of rows) {
    if (row.key.startsWith(ASSIGNMENT) && ids.has(row.value))
      positions.set(row.key.slice(ASSIGNMENT.length), row.value);
  }
  return { columns, positions, raw };
}
function currentLayout(board: TaskBoard): BatchStatement {
  return {
    sql: "SELECT 1 AS ok WHERE (SELECT value FROM _meta WHERE key=?) IS ?",
    params: [LAYOUT, board.raw],
    requireRows: 1,
  };
}
export async function writeTaskColumns(board: TaskBoard, columns: TaskColumn[]) {
  const normalized = columns.map(({ id, title }) => ({ id, title: columnTitle(title) }));
  if (!validColumns(normalized)) throw new Error("Invalid task column");
  const active = new Set(normalized.map((c) => c.id));
  const changes: BatchStatement[] = [
    currentLayout(board),
    {
      sql: "INSERT INTO _meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
      params: [LAYOUT, JSON.stringify(normalized)],
    },
  ];
  for (const column of board.columns) {
    if (!active.has(column.id))
      changes.push({
        sql: "DELETE FROM _meta WHERE key GLOB ? AND value=?",
        params: [ASSIGNMENT + "*", column.id],
      });
  }
  await execBatch(changes);
}
function place(board: TaskBoard, id: string, target: string): BatchStatement {
  if (target === "open" || target === "done")
    return { sql: "DELETE FROM _meta WHERE key=?", params: [ASSIGNMENT + id] };
  if (!board.columns.some((c) => c.id === target)) throw new Error("Unknown task column");
  return {
    sql: "INSERT INTO _meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
    params: [ASSIGNMENT + id, target],
  };
}
export async function moveBoardTask(
  board: TaskBoard,
  note: Pick<CorpusNote, "id" | "task_status">,
  target: string,
) {
  const next = target === "done" ? "done" : "open";
  const changes: BatchStatement[] = [
    currentLayout(board),
    {
      sql: `SELECT id FROM notes WHERE id=? AND kind='task' AND deleted_at IS NULL
        AND task_status IS ? AND (SELECT value FROM _meta WHERE key=?) IS ?`,
      params: [note.id, note.task_status, ASSIGNMENT + note.id, board.positions.get(note.id) ?? null],
      requireRows: 1,
    },
    place(board, note.id, target),
  ];
  if (next !== note.task_status) {
    const now = Date.now();
    changes.push({
      sql: "UPDATE notes SET task_status=?, completed_at=?, updated_at=? WHERE id=? RETURNING id",
      params: [next, next === "done" ? now : null, now, note.id],
      requireRows: 1,
    });
  }
  await execBatch(changes);
}
export async function createBoardTask(
  board: TaskBoard,
  title: string,
  target: string,
  folder: string | null,
) {
  if (!title.trim() || target === "done") throw new Error("Invalid new task");
  const id = newId();
  const now = Date.now();
  await execBatch([
    currentLayout(board),
    {
      sql: `INSERT INTO notes(id,kind,title,content_md,word_count,task_status,folder,created_at,updated_at)
        VALUES(?,'task',?,'',0,'open',?,?,?) RETURNING id`,
      params: [id, title.trim(), folder, now, now],
      requireRows: 1,
    },
    place(board, id, target),
  ]);
  return id;
}
