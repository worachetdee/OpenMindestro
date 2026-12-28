import { indexStatements } from "../local-write";
import { wikiTargetFence } from "../note-titles";
import { countWords } from "../text";
import { noteWriteStatement } from "../notewrite";
import { exec, execBatch, type BatchStatement } from "../db/client";
import { normTitle } from "../corpus";
import {
  BATCH,
  GROUP_SIZE,
  MAX_TEXT,
  decodeIndex,
  indexNote,
  planReview,
  validDestination,
  type Entry,
  type IndexedNote,
  type Connection,
  type ReviewPlan,
} from "./plan";
const PREFIX = "organize:v1:";
const fields = "notes.id,notes.title,notes.folder,notes.day,notes.updated_at";
const eligible = `notes.deleted_at IS NULL AND notes.archived=0 AND (notes.folder IS NULL OR (notes.folder <> 'Templates' AND notes.folder NOT GLOB 'Templates/*')) AND NOT EXISTS (SELECT 1 FROM tutorial WHERE note_id=notes.id) AND NOT EXISTS (SELECT 1 FROM source_links WHERE note_id=notes.id AND relation='spark')`;
export type ScanProgress = {
  scanned: number;
  total: number;
};
type ScanOptions = {
  signal: AbortSignal;
  yieldWork: () => Promise<void>;
  onProgress: (progress: ScanProgress) => void;
};
export async function scanWorkspace(options: ScanOptions): Promise<ReviewPlan> {
  const check = () => {
    options.signal.throwIfAborted();
  };
  const yieldWork = async () => {
    check();
    await options.yieldWork();
    check();
  };
  check();
  const [counts, declared, references] = await Promise.all([
    exec<{
      n: number;
    }>(`SELECT COUNT(*) AS n FROM notes WHERE ${eligible}`),
    exec<{
      name: string;
    }>("SELECT name FROM folders WHERE deleted_at IS NULL"),
    exec<{
      from_note: string;
      to_title_norm: string;
    }>("SELECT from_note,to_title_norm FROM links WHERE kind='wiki'"),
  ]);
  check();
  const total = counts[0]?.n ?? 0;
  const links = new Map<string, Set<string>>();
  for (const ref of references) {
    let set = links.get(ref.from_note);
    if (!set) links.set(ref.from_note, (set = new Set()));
    set.add(ref.to_title_norm);
  }
  const notes: IndexedNote[] = [];
  let cursor = "",
    scanned = 0;
  options.onProgress({ scanned, total });
  while (scanned < total) {
    await yieldWork();
    const page = await exec<
      Entry & {
        cache: string | null;
      }
    >(
      `SELECT ${fields}, idx.value AS cache FROM notes
       LEFT JOIN _meta AS idx ON idx.key=?||notes.id
       WHERE ${eligible} AND notes.id>? ORDER BY notes.id LIMIT ?`,
      [PREFIX, cursor, Math.min(192, total - scanned)],
    );
    check();
    if (!page.length) break;
    cursor = page[page.length - 1]!.id;
    const missing: {
      id: string;
      cache: string | null;
    }[] = [];
    for (const { cache, ...row } of page) {
      const match = decodeIndex(cache, row.updated_at);
      if (match) notes.push({ ...row, ...match });
      else missing.push({ id: row.id, cache });
    }
    scanned += page.length - missing.length;
    options.onProgress({ scanned, total });
    for (let i = 0; i < missing.length; i += BATCH) {
      await yieldWork();
      const batch = missing.slice(i, i + BATCH);
      const bodies = await exec<
        Entry & {
          text: string;
          size: number;
        }
      >(
        `SELECT ${fields}, length(content_md) AS size,
           CASE WHEN length(content_md)>? THEN substr(content_md,1,4096) ELSE content_md END AS text
         FROM notes WHERE ${eligible} AND id IN (${batch.map(() => "?").join(",")}) ORDER BY id`,
        [MAX_TEXT, ...batch.map((n) => n.id)],
      );
      check();
      const writes: BatchStatement[] = [];
      for (const { text, size, ...row } of bodies) {
        const info = indexNote(row.updated_at, text, size);
        writes.push({
          sql: `INSERT INTO _meta(key,value) SELECT ?,? FROM notes WHERE id=? AND updated_at=? AND ${eligible}
            ON CONFLICT(key) DO UPDATE SET value=CASE WHEN _meta.value IS ? THEN excluded.value ELSE _meta.value END
            RETURNING value`,
          params: [
            PREFIX + row.id,
            JSON.stringify(info),
            row.id,
            row.updated_at,
            batch.find((n) => n.id === row.id)!.cache,
          ],
        });
        await yieldWork();
      }
      check();
      const saved = writes.length ? await execBatch(writes) : [];
      check();
      for (const [i, { text, size, ...row }] of bodies.entries()) {
        const value = saved[i]?.[0]?.value;
        const info = typeof value === "string" && decodeIndex(value, row.updated_at);
        if (info) notes.push({ ...row, ...info });
      }
      scanned += batch.length;
      options.onProgress({ scanned, total });
    }
  }
  await yieldWork();
  notes.sort((a, b) => b.updated_at - a.updated_at || a.id.localeCompare(b.id));
  return planReview(
    notes,
    declared.map((row) => row.name),
    links,
    yieldWork,
  );
}
const fence = (note: Entry): BatchStatement => ({
  sql: `SELECT id FROM notes WHERE id=? AND updated_at=? AND title=? AND folder IS ? AND day IS ? AND ${eligible}`,
  params: [note.id, note.updated_at, note.title, note.folder, note.day],
  requireRows: 1,
});
export async function moveReviewed(notes: readonly Entry[], folder: string | null): Promise<Entry[]> {
  if (
    !notes.length ||
    notes.length > GROUP_SIZE ||
    new Set(notes.map((n) => n.id)).size !== notes.length ||
    (folder !== null && !validDestination(folder)) ||
    notes.some(
      (n) =>
        n.day !== null ||
        (folder === null ? !n.folder || !validDestination(n.folder) : n.folder !== null),
    )
  )
    throw new Error("Invalid filing request");
  const now = Math.max(Date.now(), ...notes.map((n) => n.updated_at + 1));
  await execBatch(
    notes.flatMap((note) => [
      fence(note),
      {
        sql: "UPDATE notes SET folder=?, updated_at=? WHERE id=? RETURNING id",
        params: [folder, now, note.id],
        requireRows: 1,
      },
    ]),
  );
  return notes.map((n) => ({ id: n.id, day: null, title: n.title, folder, updated_at: now }));
}
export function canLink(pair: Connection) {
  const { source, target } = pair;
  return (
    !pair.linked &&
    source.id !== target.id &&
    target.title === target.title.trim() &&
    !!target.title &&
    !/[\[\]\r\n]/.test(target.title) &&
    normTitle(target.title) !== normTitle(source.title)
  );
}
export async function linkReviewed(pair: Connection): Promise<void> {
  if (!canLink(pair)) throw new Error("Ambiguous link");
  const { source, target } = pair;
  const [row] = await exec<{
    content_md: string;
  }>("SELECT content_md FROM notes WHERE id=?", [source.id]);
  if (!row) throw Error("Missing source");
  const now = Math.max(Date.now(), source.updated_at + 1);
  const md = row.content_md + (row.content_md ? "\n\n" : "") + "[[" + target.title + "]]";
  await execBatch([
    fence(source),
    fence(target),
    wikiTargetFence(target.title, target.id),
    {
      sql: "INSERT INTO note_revisions(note_id,title,content_md,cause,created_at) SELECT id,title,content_md,'link',? FROM notes WHERE id=?",
      params: [now, source.id],
    },
    {
      ...noteWriteStatement(
        source.id,
        { content_md: md, word_count: countWords(md) },
        { content_md: row.content_md },
        now,
      ),
      requireRows: 1,
    },
    ...indexStatements(source.id, md, now),
  ]);
}
export async function hideReviewed(
  notes: readonly IndexedNote[],
  kind: "copy" | "folder" | `pair:${string}`,
) {
  if (!notes.length || notes.length > GROUP_SIZE || kind.length > 160) throw new Error("Invalid group");
  await execBatch(
    notes.flatMap((note) => [
      fence(note),
      {
        sql: `UPDATE _meta SET value=json_insert(value,'$.hidden[#]',?) WHERE key=?
      AND json_extract(value,'$.revision')=? AND json_array_length(value,'$.hidden')<64
      AND NOT EXISTS (SELECT 1 FROM json_each(_meta.value,'$.hidden') WHERE value=?)`,
        params: [kind, PREFIX + note.id, note.updated_at, kind],
      },
      {
        sql: `SELECT key FROM _meta WHERE key=? AND json_extract(value,'$.revision')=?
      AND EXISTS (SELECT 1 FROM json_each(_meta.value,'$.hidden') WHERE value=?)`,
        params: [PREFIX + note.id, note.updated_at, kind],
        requireRows: 1,
      },
    ]),
  );
}
