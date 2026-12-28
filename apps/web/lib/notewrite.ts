import type { NotePatch } from "./notesave";
const fields = ["title", "content_md", "word_count", "type_theme"] as const;
export function noteWriteStatement(
  id: string,
  patch: NotePatch,
  expected?: NotePatch,
  now = Date.now(),
) {
  const sets = ["updated_at = ?"];
  const params: unknown[] = [now];
  for (const field of fields) {
    if (patch[field] === undefined) continue;
    sets.push(`${field} = ?`);
    params.push(patch[field]);
  }
  const where = ["id = ?", "deleted_at IS NULL"];
  params.push(id);
  for (const field of fields) {
    if (patch[field] === undefined || expected?.[field] === undefined) continue;
    where.push(`(${field} IS ? OR ${field} IS ?)`);
    params.push(expected[field], patch[field]);
  }
  return {
    sql: `UPDATE notes SET ${sets.join(", ")} WHERE ${where.join(" AND ")} RETURNING id`,
    params,
  };
}
