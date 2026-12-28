import { exec, execBatch } from "@/lib/db/client";
import { normTitle, titleTargets } from "./note-titles";
import { notePurgeStatements } from "@/lib/notepurge";
import type { SchedulePatch } from "@/lib/calendar";
export type NoteKind = "note" | "task";
export type TaskStatus = "open" | "done";
export type TaskPriority = "low" | "medium" | "high";
export type WorkType = "note" | "task" | "goal";
export interface CorpusNote {
  id: string;
  kind: NoteKind;
  title: string;
  content_md: string;
  task_status: TaskStatus | null;
  word_count: number;
  due_at: number | null;
  scheduled_at: number | null;
  scheduled_minutes: number | null;
  completed_at: number | null;
  day: string | null;
  folder: string | null;
  type_theme: string | null;
  is_goal: 0 | 1;
  priority: TaskPriority | null;
  goal_id: string | null;
  tags: string[];
  created_at: number;
  updated_at: number;
}
const INSERT_COLUMNS = "id, kind, title, content_md, task_status, word_count, created_at, updated_at";
export const SELECT_COLUMNS =
  "id, kind, title, content_md, task_status, word_count, due_at, scheduled_at, scheduled_minutes, completed_at, day, folder, type_theme, is_goal, priority, goal_id, created_at, updated_at";
const tagsCsv = (alias: string) =>
  `(SELECT group_concat(tag) FROM note_tags nt WHERE nt.note_id = ${alias}.id) AS tags_csv`;
type NoteRow = Omit<CorpusNote, "tags"> & {
  tags_csv: string | null;
};
function mapNote(row: NoteRow): CorpusNote {
  const { tags_csv, ...note } = row;
  const tags = tags_csv ? tags_csv.split(",") : [];
  return { ...note, tags };
}
export async function setWorkType(id: string, type: WorkType): Promise<void> {
  const kind: NoteKind = type === "note" ? "note" : "task";
  const leavingGoal = type === "goal" ? 0 : 1;
  const now = Date.now();
  await exec(
    `UPDATE notes
     SET kind = CASE WHEN id = ? THEN ? ELSE kind END,
         is_goal = CASE WHEN id = ? THEN ? ELSE is_goal END,
         task_status = CASE
           WHEN id <> ? THEN task_status
           WHEN ? = 'note' THEN NULL
           WHEN task_status IN ('open', 'done') THEN task_status
           ELSE 'open'
         END,
         completed_at = CASE
           WHEN id = ? AND ? = 'note' THEN NULL
           ELSE completed_at
         END,
         priority = CASE
           WHEN id = ? AND ? = 'note' THEN NULL
           ELSE priority
         END,
         goal_id = CASE
           WHEN id = ? AND ? = 'note' THEN NULL
           WHEN ? = 1 AND goal_id = ? THEN NULL
           ELSE goal_id
         END,
         updated_at = ?
     WHERE id = ? OR (? = 1 AND goal_id = ?)`,
    [
      id,
      kind,
      id,
      type === "goal" ? 1 : 0,
      id,
      type,
      id,
      type,
      id,
      type,
      id,
      type,
      leavingGoal,
      id,
      now,
      id,
      leavingGoal,
      id,
    ],
  );
}
export async function setTaskStatus(id: string, status: TaskStatus): Promise<boolean> {
  const now = Date.now();
  const changed = await exec(
    "UPDATE notes SET task_status = ?, completed_at = ?, updated_at = ? WHERE id = ? AND kind = 'task' AND deleted_at IS NULL AND task_status IS NOT ? RETURNING id",
    [status, status === "done" ? now : null, now, id, status],
  );
  return changed.length > 0;
}
export async function trashNote(id: string): Promise<void> {
  await exec("UPDATE notes SET deleted_at = ? WHERE id = ?", [Date.now(), id]);
}
export { normTitle };
export function unescapeMarkdown(text: string): string {
  return text.replace(/\\([!-/:-@[-`{-~])/g, "$1");
}
export function extractWikiLinks(md: string): string[] {
  const targets = new Set<string>();
  for (const match of md.matchAll(/\[\[([^\[\]\n]+)\]\]/g)) {
    const target = normTitle(unescapeMarkdown(match[1] ?? ""));
    if (target) targets.add(target);
  }
  return [...targets];
}
export interface BacklinkRow {
  id: string;
  title: string;
  kind: NoteKind;
  task_status: TaskStatus | null;
  is_goal: 0 | 1;
  updated_at: number;
}
export async function getBacklinks(title: string): Promise<BacklinkRow[]> {
  const norm = normTitle(title);
  if (!norm) return [];
  const rows = await exec<BacklinkRow>(
    `SELECT DISTINCT n.id, n.title, n.kind, n.task_status, n.is_goal, n.updated_at
     FROM links l JOIN notes n ON n.id = l.from_note
     WHERE l.to_title_norm = ? AND n.deleted_at IS NULL AND n.archived = 0
     ORDER BY n.updated_at DESC`,
    [norm],
  );
  return rows.map((row) => ({ ...row, title: row.title }));
}
async function titledNotes(
  titles: readonly string[],
  family: boolean,
  first = false,
): Promise<CorpusNote[]> {
  const hits = await titleTargets(titles, family ? "family" : "all");
  if (!hits.length) return [];
  const wanted = new Map((first ? hits.slice(0, 1) : hits).map((n) => [n.id, n.title]));
  const rows = await exec<NoteRow>(
    `SELECT ${SELECT_COLUMNS}, ${tagsCsv("notes")} FROM notes
     WHERE id IN (SELECT value FROM json_each(?)) AND deleted_at IS NULL`,
    [JSON.stringify([...wanted.keys()])],
  );
  return rows.filter((row) => wanted.get(row.id) === row.title).map(mapNote);
}
export async function findByTitle(title: string): Promise<CorpusNote | null> {
  return (await titledNotes([title], false, true))[0] ?? null;
}
export function findAllByTitles(titles: readonly string[]) {
  return titledNotes(titles, false);
}
export interface GraphNode {
  key: string;
  id: string | null;
  title: string;
  kind: NoteKind | null;
  task_status: TaskStatus | null;
  dir: "out" | "in" | "both";
  relationship: "wiki" | "goal";
}
export async function getNeighborhood(note: CorpusNote): Promise<GraphNode[]> {
  const links = await exec<{
    key: string;
  }>("SELECT to_title_norm AS key FROM links WHERE from_note=? AND kind='wiki'", [note.id]);
  const targets = await titleTargets(
    links.map((link) => link.key),
    "visible",
  );
  const out = new Map<string, typeof targets>();
  for (const row of targets) {
    const key = normTitle(row.title);
    const group = out.get(key) ?? [];
    group.push(row);
    out.set(key, group);
  }
  const nodes = new Map<string, GraphNode>();
  const merge = (next: GraphNode) => {
    const key = next.id ? `id:${next.id}` : `phantom:${next.key}`;
    const existing = nodes.get(key);
    if (!existing) {
      nodes.set(key, next);
      return;
    }
    existing.dir = existing.dir === next.dir ? existing.dir : "both";
    if (next.relationship === "goal") existing.relationship = "goal";
  };
  for (const { key } of links) {
    const matches = out.get(key) ?? [null];
    for (const row of matches) {
      merge({
        key,
        id: row?.id ?? null,
        title: row?.title ?? key,
        kind: row?.kind ?? null,
        task_status: row?.task_status ?? null,
        dir: "out",
        relationship: "wiki",
      });
    }
  }
  const incoming = note.title ? await getBacklinks(note.title) : [];
  for (const row of incoming) {
    merge({
      key: `id:${row.id}`,
      id: row.id,
      title: row.title,
      kind: row.kind,
      task_status: row.task_status,
      dir: "in",
      relationship: "wiki",
    });
  }
  if (note.kind === "task" && note.goal_id && note.goal_id !== note.id) {
    const goals = await exec<NoteRow>(
      `SELECT ${SELECT_COLUMNS}, ${tagsCsv("notes")} FROM notes
       WHERE id = ? AND deleted_at IS NULL AND archived = 0
         AND kind = 'task' AND is_goal = 1 LIMIT 1`,
      [note.goal_id],
    );
    const goal = goals[0] ? mapNote(goals[0]) : null;
    if (goal) {
      merge({
        key: `id:${goal.id}`,
        id: goal.id,
        title: goal.title,
        kind: goal.kind,
        task_status: goal.task_status,
        dir: "out",
        relationship: "goal",
      });
    }
  }
  if (note.is_goal === 1) {
    const assigned = await exec<NoteRow>(
      `SELECT ${SELECT_COLUMNS}, ${tagsCsv("notes")} FROM notes
       WHERE goal_id = ? AND id <> ? AND kind = 'task'
         AND deleted_at IS NULL AND archived = 0`,
      [note.id, note.id],
    );
    for (const row of assigned.map(mapNote)) {
      merge({
        key: `id:${row.id}`,
        id: row.id,
        title: row.title,
        kind: row.kind,
        task_status: row.task_status,
        dir: "in",
        relationship: "goal",
      });
    }
  }
  return [...nodes.values()].filter((n) => n.id !== note.id);
}
export type CorpusEdgeKind = "wiki" | "goal" | "project";
export interface CorpusEdge {
  from: string;
  to: string;
  kind: CorpusEdgeKind;
}
const EDGE_PRIORITY: Record<CorpusEdgeKind, number> = {
  wiki: 1,
  project: 2,
  goal: 3,
};
export function canonicalCorpusEdges(edges: readonly CorpusEdge[]): CorpusEdge[] {
  const pairs = new Map<string, CorpusEdge>();
  for (const edge of edges) {
    if (edge.from === edge.to) continue;
    const key = edge.from < edge.to ? `${edge.from}|${edge.to}` : `${edge.to}|${edge.from}`;
    const existing = pairs.get(key);
    if (!existing || EDGE_PRIORITY[edge.kind] > EDGE_PRIORITY[existing.kind]) {
      pairs.set(key, edge);
    }
  }
  return [...pairs.values()];
}
export function resolveGoalEdges(notes: readonly CorpusNote[]): CorpusEdge[] {
  const goals = new Set(
    notes.filter((note) => note.kind === "task" && note.is_goal === 1).map((note) => note.id),
  );
  return notes.flatMap((note) =>
    note.kind === "task" && note.goal_id && note.goal_id !== note.id && goals.has(note.goal_id)
      ? [{ from: note.id, to: note.goal_id, kind: "goal" as const }]
      : [],
  );
}
export interface CorpusGraph {
  notes: CorpusNote[];
  edges: CorpusEdge[];
  phantoms: {
    title: string;
    from: string[];
  }[];
}
export async function getGraph(): Promise<CorpusGraph> {
  const notes = await listCorpus("");
  const byTitle = new Map<string, CorpusNote>();
  for (const note of notes) {
    if (note.title) byTitle.set(normTitle(note.title), note);
  }
  const links = await exec<{
    from_note: string;
    to_title_norm: string;
  }>(`SELECT l.from_note, l.to_title_norm FROM links l
     JOIN notes n ON n.id = l.from_note
     WHERE l.kind = 'wiki' AND n.deleted_at IS NULL AND n.archived = 0`);
  const edges: CorpusEdge[] = [];
  const refs = await exec<{ note_id: string; source_id: string }>(
    "SELECT note_id,source_id FROM source_links",
  );
  const present = new Set(notes.map((n) => n.id));
  for (const r of refs)
    if (present.has(r.note_id) && present.has(r.source_id))
      edges.push({ from: r.note_id, to: r.source_id, kind: "wiki" });
  const phantomMap = new Map<string, string[]>();
  for (const link of links) {
    const target = byTitle.get(link.to_title_norm);
    if (target) {
      if (target.id !== link.from_note)
        edges.push({ from: link.from_note, to: target.id, kind: "wiki" });
    } else {
      const sources = phantomMap.get(link.to_title_norm) ?? [];
      sources.push(link.from_note);
      phantomMap.set(link.to_title_norm, sources);
    }
  }
  return {
    notes,
    edges: canonicalCorpusEdges([...edges, ...resolveGoalEdges(notes)]),
    phantoms: [...phantomMap.entries()].map(([title, from]) => ({
      title,
      from,
    })),
  };
}
export function normFolder(path: string): string | null {
  const clean = path
    .split(/[\\/]+/)
    .map((part) => part.trim().replace(/[\u0000-\u001f<>:"|?*]/g, "-"))
    .filter((part) => Boolean(part) && part !== "." && part !== "..")
    .join("/");
  return clean || null;
}
export function newFolderName(path: string): string | null {
  if (path.split(/[\\/]+/).some((part) => [".", ".."].includes(part.trim()))) return null;
  return normFolder(path);
}
export async function setFolder(id: string, folder: string | null): Promise<void> {
  // Only the explicit clear action passes null. Keep existing names from
  // imported workspaces intact when moving a note to a listed project.
  if (folder !== null && !newFolderName(folder)) throw new Error("Invalid project name");
  const rows = await exec(
    "UPDATE notes SET folder = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL RETURNING id",
    [folder, Date.now(), id],
  );
  if (!rows.length) throw new Error("Another edit reached this note.");
}
export async function declareFolder(name: string, description?: string): Promise<string> {
  const clean = newFolderName(name);
  if (!clean) throw new Error("a folder needs a name");

  const now = Date.now();
  await exec(
    `INSERT INTO folders (name, description, created_at, updated_at, deleted_at)
     VALUES (?, ?, ?, ?, NULL)
     ON CONFLICT(name) DO UPDATE SET
       description = excluded.description,
       updated_at = excluded.updated_at,
       deleted_at = NULL`,
    [clean, description?.trim() || null, now, now],
  );
  return clean;
}
export async function deleteFolder(folder: string): Promise<number> {
  const now = Date.now();
  const [counts] = await execBatch([
    {
      sql: "SELECT COUNT(*) AS n FROM notes WHERE folder = ? AND deleted_at IS NULL",
      params: [folder],
    },
    {
      sql: "UPDATE notes SET folder = NULL, updated_at = ? WHERE folder = ?",
      params: [now, folder],
    },
    {
      sql: "UPDATE folders SET deleted_at = ?, updated_at = ? WHERE name = ? AND deleted_at IS NULL",
      params: [now, now, folder],
    },
  ]);
  return Number(counts?.[0]?.n ?? 0);
}
export async function listFolders(): Promise<
  {
    folder: string;
    count: number;
    description: string | null;
  }[]
> {
  const rows = await exec<{
    folder: string;
    count: number;
    description: string | null;
  }>(`SELECT n.folder AS folder, COUNT(*) AS count, f.description AS description
     FROM notes n
     LEFT JOIN folders f ON f.name = n.folder AND f.deleted_at IS NULL
     WHERE n.folder IS NOT NULL AND n.deleted_at IS NULL AND n.archived = 0
     GROUP BY n.folder
     UNION
     SELECT name AS folder, 0 AS count, description FROM folders
     WHERE deleted_at IS NULL
       AND name NOT IN (
         SELECT folder FROM notes
         WHERE folder IS NOT NULL AND deleted_at IS NULL AND archived = 0
       )
     ORDER BY folder`);
  return rows.map((row) => ({
    ...row,
    folder: row.folder,
    description: row.description ? row.description : null,
  }));
}
export async function listDeclaredFolders(): Promise<string[]> {
  const rows = await exec<{
    name: string;
  }>("SELECT name FROM folders WHERE deleted_at IS NULL ORDER BY name");
  return rows.map((r) => r.name);
}
export async function setGoal(id: string, on: boolean): Promise<void> {
  await setWorkType(id, on ? "goal" : "task");
}
export function extractTags(md: string): string[] {
  const tags = new Set<string>();
  for (const match of md.matchAll(/(^|\s)#([\p{L}\p{N}][\p{L}\p{M}\p{N}\-_]*)/gu)) {
    tags.add((match[2] ?? "").toLowerCase());
  }
  return [...tags].filter(Boolean);
}
export async function listTags(): Promise<
  {
    tag: string;
    count: number;
  }[]
> {
  const rows = await exec<{
    tag: string;
    count: number;
  }>(`SELECT nt.tag AS tag, COUNT(*) AS count
     FROM note_tags nt JOIN notes n ON n.id = nt.note_id
     WHERE n.deleted_at IS NULL AND n.archived = 0
     GROUP BY nt.tag ORDER BY count DESC, tag`);
  return rows.map((row) => ({ ...row, tag: row.tag }));
}
export interface RevisionRow {
  id: number;
  note_id: string;
  title: string;
  content_md: string;
  cause: string;
  created_at: number;
}
export async function listRevisions(noteId: string): Promise<RevisionRow[]> {
  const rows = await exec<RevisionRow>(
    "SELECT id, note_id, title, content_md, cause, created_at FROM note_revisions WHERE note_id = ? ORDER BY created_at DESC, id DESC",
    [noteId],
  );
  return rows.map((row) => ({
    ...row,
    title: row.title,
    content_md: row.content_md,
  }));
}
export async function listTrash(): Promise<
  (CorpusNote & {
    deleted_at: number;
  })[]
> {
  const rows = await exec<
    NoteRow & {
      deleted_at: number;
    }
  >(`SELECT ${SELECT_COLUMNS}, deleted_at, ${tagsCsv("notes")} FROM notes
     WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC`);
  return rows.map((row) => ({ ...mapNote(row), deleted_at: row.deleted_at }));
}
export async function restoreNote(id: string): Promise<void> {
  await exec("UPDATE notes SET deleted_at = NULL, updated_at = ? WHERE id = ?", [Date.now(), id]);
}
export async function purgeNote(id: string): Promise<void> {
  await purgeRows([{ id }]);
}
export async function emptyTrash(): Promise<number> {
  const cutoff = Date.now();
  const doomed = await exec<{
    id: string;
  }>("SELECT id FROM notes WHERE deleted_at IS NOT NULL AND deleted_at < ?", [cutoff]);
  return purgeRows(doomed, cutoff);
}
async function purgeRows(
  doomed: Array<{
    id: string;
  }>,
  cutoff?: number,
): Promise<number> {
  let purged = 0;
  for (const row of doomed) {
    for (let attempt = 0; ; attempt++) {
      try {
        const results = await execBatch(notePurgeStatements(row.id, Date.now(), cutoff));
        purged += results.at(-1)!.length;
        break;
      } catch (error) {
        if (attempt >= 2 || !String(error).includes("precondition")) throw error;
      }
    }
  }
  return purged;
}
export async function setTaskMeta(
  id: string,
  patch: {
    priority?: TaskPriority | null;
    goal_id?: string | null;
  },
): Promise<void> {
  if (patch.goal_id) {
    if (patch.goal_id === id) {
      throw new Error("a task cannot point toward itself");
    }
    const rows = await exec<{
      source_kind: NoteKind;
      target_goal: number;
    }>(
      `SELECT s.kind AS source_kind,
              CASE WHEN g.id IS NOT NULL AND g.kind = 'task' AND g.is_goal = 1
                THEN 1 ELSE 0 END AS target_goal
       FROM notes s
       LEFT JOIN notes g
         ON g.id = ? AND g.deleted_at IS NULL AND g.archived = 0
       WHERE s.id = ? AND s.deleted_at IS NULL
       LIMIT 1`,
      [patch.goal_id, id],
    );
    if (rows[0]?.source_kind !== "task" || rows[0]?.target_goal !== 1) {
      throw new Error("Toward must connect a task to a live Goal");
    }
  }
  const sets: string[] = ["updated_at = ?"];
  const params: unknown[] = [Date.now()];
  for (const key of ["priority", "goal_id"] as const) {
    if (patch[key] !== undefined) {
      sets.push(`${key} = ?`);
      params.push(patch[key]);
    }
  }
  params.push(id);
  await exec(`UPDATE notes SET ${sets.join(", ")} WHERE id = ?`, params);
}
type ScheduleFields = Pick<CorpusNote, "due_at" | "scheduled_at" | "scheduled_minutes">;
export async function setSchedule(
  note: ScheduleFields & Pick<CorpusNote, "id" | "kind">,
  patch: Partial<ScheduleFields>,
): Promise<void> {
  const sets: string[] = ["updated_at = ?"];
  const params: unknown[] = [Date.now()];
  const where = ["id = ?", "deleted_at IS NULL"];
  for (const key of ["due_at", "scheduled_at", "scheduled_minutes"] as const) {
    if (patch[key] !== undefined) {
      sets.push(`${key} = ?`);
      params.push(patch[key]);
    }
  }
  where.push("kind = ?");
  params.push(note.id, note.kind);
  for (const key of ["due_at", "scheduled_at", "scheduled_minutes"] as const) {
    if (patch[key] === undefined) continue;
    where.push(`${key} IS ?`);
    params.push(note[key]);
  }
  const changed = await exec(
    `UPDATE notes SET ${sets.join(", ")} WHERE ${where.join(" AND ")} RETURNING id`,
    params,
  );
  if (!changed.length) throw new Error("Schedule changed");
}
export interface EventRow {
  id: string;
  source: "local" | "ics" | "google";
  external_id: string | null;
  calendar_id: string | null;
  title: string;
  start_at: number;
  end_at: number | null;
  all_day: number;
  created_at: number;
  updated_at: number;
}
export async function listEventsBetween(from: number, to: number): Promise<EventRow[]> {
  const rows = await exec<EventRow>(
    `SELECT * FROM events
     WHERE deleted_at IS NULL AND (start_at >= ? OR end_at > ?) AND start_at < ?
     ORDER BY start_at`,
    [from, from, to],
  );
  return rows;
}
export async function insertCalendarNote(
  id: string,
  title: string,
  schedule: SchedulePatch,
  previous?: EventRow,
): Promise<void> {
  if (schedule.scheduled_at === null || (previous && previous.source !== "local"))
    throw new Error("Calendar entry is not writable");
  const now = Date.now();
  const { scheduled_at, scheduled_minutes } = schedule;
  await execBatch([
    ...(previous
      ? [
          {
            sql: `UPDATE events SET deleted_at = ?, updated_at = ?
            WHERE id = ? AND source = 'local' AND deleted_at IS NULL AND title = ?
              AND start_at = ? AND end_at IS ? AND all_day = ? RETURNING id`,
            params: [
              now,
              now,
              previous.id,
              previous.title,
              previous.start_at,
              previous.end_at,
              previous.all_day,
            ],
            requireRows: 1,
          },
        ]
      : []),
    {
      sql: `INSERT INTO notes (${INSERT_COLUMNS}, scheduled_at, scheduled_minutes)
            VALUES (?, 'note', ?, '', NULL, 0, ?, ?, ?, ?)${previous ? "" : " ON CONFLICT(id) DO NOTHING"}`,
      params: [id, title, now, now, scheduled_at, scheduled_minutes],
    },
    {
      sql: `SELECT id FROM notes WHERE id = ? AND kind = 'note' AND deleted_at IS NULL
            AND title = ? AND scheduled_at = ? AND scheduled_minutes IS ?`,
      params: [id, title, scheduled_at, scheduled_minutes],
      requireRows: 1,
    },
  ]);
}
export async function listCorpus(query?: string): Promise<CorpusNote[]> {
  const q = (query ?? "").trim();
  if (!q) {
    const rows = await exec<NoteRow>(`SELECT ${SELECT_COLUMNS}, ${tagsCsv("notes")} FROM notes
       WHERE deleted_at IS NULL AND archived = 0
       ORDER BY updated_at DESC`);
    return rows.map(mapNote);
  }
  const tokens = q.replace(/["']/g, " ").split(/\s+/).filter(Boolean);
  const unspaced = tokens.filter((token) => UNSPACED.test(token)).slice(0, SUBSTRING_TERMS);
  const match = tokens
    .filter((token) => !UNSPACED.test(token))
    .map((token) => `"${token}"*`)
    .join(" ");
  if (!match && !unspaced.length) return [];
  const columns = SELECT_COLUMNS.split(", ")
    .map((column) => "n." + column)
    .join(", ");
  const contains = unspaced.map(
    () => `(n.title LIKE ? ESCAPE '\\' OR n.content_md LIKE ? ESCAPE '\\')`,
  );
  const patterns = unspaced.map(likePattern);
  const rows = match
    ? await exec<NoteRow>(
        `SELECT ${columns}, ${tagsCsv("n")}
         FROM notes_fts f
         JOIN notes n ON n.rowid = f.rowid
         WHERE notes_fts MATCH ? AND n.deleted_at IS NULL AND n.archived = 0${contains.map((test) => ` AND ${test}`).join("")}
         ORDER BY rank`,
        [match, ...patterns.flatMap((p) => [p, p])],
      )
    : await exec<NoteRow>(
        `SELECT ${columns}, ${tagsCsv("n")}
         FROM notes n
         WHERE n.deleted_at IS NULL AND n.archived = 0 AND ${contains.join(" AND ")}`,
        patterns.flatMap((p) => [p, p]),
      );
  if (match) return rows.map(mapNote);
  const words = unspaced.map((term) => term.toLowerCase());
  const inTitle = new Map(
    rows.map((row) => [row, words.filter((word) => row.title.toLowerCase().includes(word)).length]),
  );
  return rows
    .sort(
      (a, b) =>
        inTitle.get(b)! - inTitle.get(a)! ||
        b.updated_at - a.updated_at ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    )
    .map(mapNote);
}
const UNSPACED =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const SUBSTRING_TERMS = 16;
const likePattern = (term: string) => `%${term.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
