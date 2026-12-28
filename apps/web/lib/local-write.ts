import { execBatch, type BatchStatement } from "./db/client";
import { newId } from "./id";
import { countWords } from "./text";
import { extractWikiLinks, extractTags, type CorpusNote, type WorkType } from "./corpus";
import { noteWriteStatement } from "./notewrite";
import type { NotePatch } from "./notesave";

export function blankNote(folder: string | null = null): CorpusNote {
  return {
    id: newId(),
    kind: "note",
    title: "",
    content_md: "",
    task_status: null,
    word_count: 0,
    due_at: null,
    scheduled_at: null,
    scheduled_minutes: null,
    completed_at: null,
    day: null,
    folder,
    type_theme: null,
    is_goal: 0,
    priority: null,
    goal_id: null,
    tags: [],
    created_at: Date.now(),
    updated_at: Date.now(),
  };
}
export function indexStatements(id: string, md: string, now = Date.now()): BatchStatement[] {
  const statements: BatchStatement[] = [
    { sql: "DELETE FROM links WHERE from_note=? AND kind='wiki'", params: [id] },
    { sql: "DELETE FROM note_tags WHERE note_id=?", params: [id] },
  ];
  // Keep the number of SQL statements independent of the length of a note.
  statements.push({
    sql: "INSERT OR IGNORE INTO links(from_note,to_title_norm,kind,created_at) SELECT ?,value,'wiki',? FROM json_each(?)",
    params: [id, now, JSON.stringify(extractWikiLinks(md))],
  });
  statements.push({
    sql: "INSERT OR IGNORE INTO note_tags(note_id,tag) SELECT ?,value FROM json_each(?)",
    params: [id, JSON.stringify(extractTags(md))],
  });
  return statements;
}

export function insertStatements(note: CorpusNote): BatchStatement[] {
  return [
    {
      sql: `INSERT INTO notes(id,kind,title,content_md,task_status,word_count,created_at,updated_at,folder,is_goal,priority,goal_id,scheduled_at,scheduled_minutes,due_at,completed_at,type_theme)
 VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id`,
      params: [
        note.id,
        note.kind,
        note.title,
        note.content_md,
        note.task_status,
        countWords(note.content_md),
        note.created_at,
        note.updated_at,
        note.folder,
        note.is_goal,
        note.priority,
        note.goal_id,
        note.scheduled_at,
        note.scheduled_minutes,
        note.due_at,
        note.completed_at,
        note.type_theme,
      ],
      requireRows: 1,
    },
    ...indexStatements(note.id, note.content_md),
  ];
}
export async function createLocalNote(
  title: string,
  md = "",
  type: WorkType = "note",
  folder: string | null = null,
) {
  const note = blankNote(folder);
  note.title = title;
  note.content_md = md;
  if (type !== "note") {
    note.kind = "task";
    note.task_status = "open";
    note.is_goal = type === "goal" ? 1 : 0;
  }
  await execBatch(insertStatements(note));
  return note.id;
}

// Archive and index the exact version that won the compare-and-write, atomically.
// A retry after a lost acknowledgement can't create an extra history entry.
export async function writeLocalNote(
  id: string,
  patch: NotePatch,
  expected: NotePatch | undefined,
  draft?: CorpusNote,
) {
  const now = Date.now();
  const statements: BatchStatement[] = [];
  if (draft)
    statements.push({
      sql: "INSERT OR IGNORE INTO notes(id,folder,created_at,updated_at) VALUES (?,?,?,?)",
      params: [id, draft.folder, draft.created_at, now],
    });
  statements.push({
    sql: `INSERT INTO note_revisions(note_id,title,content_md,cause,created_at)
 SELECT id,title,content_md,?,? FROM notes WHERE id=? AND deleted_at IS NULL AND (title<>'' OR content_md<>'')
 AND (title IS NOT coalesce(?,title) OR content_md IS NOT coalesce(?,content_md))`,
    params: [
      patch.restorePoint ? "restore" : "autosave",
      now,
      id,
      patch.title ?? null,
      patch.content_md ?? null,
    ],
  });
  statements.push({ ...noteWriteStatement(id, patch, expected, now), requireRows: 1 });
  if (patch.content_md !== undefined) statements.push(...indexStatements(id, patch.content_md, now));
  statements.push({
    sql: `DELETE FROM note_revisions WHERE note_id=? AND id NOT IN (SELECT id FROM note_revisions WHERE note_id=? ORDER BY created_at DESC,id DESC LIMIT 50)`,
    params: [id, id],
  });
  await execBatch(statements);
}

// A draft can be offered again after an interrupted acknowledgement. Keep
// only an identical recovery copy and commit its tag and link indexes with it.
export async function insertRecoveryNote(id: string, snapshot: NotePatch) {
  const title = snapshot.title ?? "",
    md = snapshot.content_md ?? "",
    now = Date.now();
  await execBatch([
    {
      sql: "INSERT INTO notes(id,title,content_md,word_count,created_at,updated_at,type_theme) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING",
      params: [id, title, md, countWords(md), now, now, snapshot.type_theme ?? null],
    },
    {
      sql: "SELECT id FROM notes WHERE id=? AND title=? AND content_md=? AND deleted_at IS NULL",
      params: [id, title, md],
      requireRows: 1,
    },
    ...indexStatements(id, md, now),
  ]);
}
