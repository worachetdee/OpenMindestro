import { exec, type BatchStatement } from "./db/client";
import type { NoteKind, TaskStatus } from "./corpus";
export function normTitle(title: string) {
  return title.trim().toLowerCase();
}
type Target = {
  id: string;
  title: string;
  folder: string | null;
  kind: NoteKind;
  task_status: TaskStatus | null;
};
export async function titleTargets(
  titles: readonly string[],
  scope: "all" | "family" | "visible" = "all",
): Promise<Target[]> {
  if (!titles.length) return [];
  const family = scope === "family";
  const wanted = new Set(titles.map(normTitle));
  const candidates = await exec<Target>(
    `SELECT id, title, folder, kind, task_status FROM notes WHERE deleted_at IS NULL${scope === "visible" ? " AND archived=0" : ""}${
      family
        ? ""
        : `
       AND (lower(trim(title)) IN (SELECT value FROM json_each(?)) OR title GLOB '*[^ -~]*')`
    }`,
    family ? [] : [JSON.stringify([...wanted])],
  );
  return candidates.filter((row) => {
    const key = normTitle(row.title);
    return (
      wanted.has(key) || (family && [...wanted].some((title) => key.startsWith(title + " · conflict")))
    );
  });
}
export function wikiTargetFence(title: string, id?: string): BatchStatement {
  return {
    sql: `SELECT id, title FROM notes WHERE deleted_at IS NULL AND lower(trim(title))=lower(trim(?))${id === undefined ? "" : " AND id=?"}
      AND (SELECT count(*) FROM notes WHERE deleted_at IS NULL AND lower(trim(title))=lower(trim(?)))=1`,
    params: [title, ...(id === undefined ? [] : [id]), title],
    requireRows: 1,
    requireUniqueTitle: true,
  };
}
