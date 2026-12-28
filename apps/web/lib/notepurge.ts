import type { BatchStatement } from "./db/client";
export function notePurgeStatements(id: string, now: number, cutoff?: number): BatchStatement[] {
  if (
    typeof id !== "string" ||
    !id ||
    !Number.isSafeInteger(now) ||
    now < 0 ||
    (cutoff !== undefined && !Number.isFinite(cutoff))
  )
    throw new Error("Invalid note purge target or time");
  const eligibility = `purge_target.id = ? AND purge_target.deleted_at IS NOT NULL${cutoff === undefined ? "" : " AND purge_target.deleted_at < ?"}`;
  const guard = `EXISTS (SELECT 1 FROM notes AS purge_target WHERE ${eligibility})`;
  const guardParams = cutoff === undefined ? [id] : [id, cutoff];
  const statements: BatchStatement[] = [
    {
      sql: `UPDATE notes SET goal_id = NULL, updated_at = ? WHERE goal_id = ? AND ${guard}`,
      params: [now, id, ...guardParams],
    },
  ];
  statements.push({
    sql: `DELETE FROM _meta WHERE key IN (?,?) AND ${guard}`,
    params: ["organize:v1:" + id, "task_board:v1:task:" + id, ...guardParams],
  });
  // Forget only receipts owned by this note. A file can then be imported
  // again after permanent deletion, even when its contents are unchanged.
  statements.push({
    sql: `DELETE FROM _meta WHERE key GLOB 'import:v1:*' AND
       CASE WHEN json_valid(value) THEN json_extract(value,'$.noteId')=? ELSE 0 END AND ${guard}`,
    params: [id, ...guardParams],
  });
  statements.push({
    sql: `UPDATE _meta SET value=(SELECT json_group_array(j.value) FROM json_each(_meta.value) j WHERE j.value<>?)
       WHERE key='pinned_notes' AND json_valid(value) AND ${guard}`,
    params: [id, ...guardParams],
  });
  for (const [table, predicate] of [
    ["links", "from_note = ?"],
    ["note_tags", "note_id = ?"],
    ["note_revisions", "note_id = ?"],

    ["space_nodes", "note_id = ?"],
  ])
    statements.push({
      sql: `DELETE FROM ${table} WHERE ${predicate} AND ${guard}`,
      params: [id, ...guardParams],
    });
  statements.push({
    sql: `DELETE FROM notes WHERE id = ? AND ${guard} RETURNING id`,
    params: [id, ...guardParams],
  });
  return statements;
}
