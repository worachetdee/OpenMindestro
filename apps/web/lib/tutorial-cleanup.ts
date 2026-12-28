import { exec, execBatch, type BatchStatement } from "./db/client";
import { hasNoteDraft } from "./draftrecovery";
import { blankNote, insertStatements } from "./local-write";
import { importDigest } from "./importplan";
import { normTitle } from "./note-titles";
import { tr, type Lang } from "./i18n";
import { TOUR } from "@/locales/tour";

type Example = {
  id: string;
  title: string;
  content_md: string;
  created_at: number;
  fingerprint: string;
};
export type TutorialPlan = { examples: Example[]; total: number; declared: boolean };

function fingerprint(n: Omit<Example, "fingerprint">) {
  return importDigest(JSON.stringify([n.id, n.created_at, n.title, n.content_md]));
}

export async function addExamples(lang: Lang) {
  const statements: BatchStatement[] = [
    {
      sql: `SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM tutorial) AND NOT EXISTS(SELECT 1 FROM notes WHERE folder='Tutorial' AND deleted_at IS NULL)`,
      params: [],
      requireRows: 1,
    },
  ];
  let first = "";
  for (const [name, content] of [
    ["walk", "walkText"],
    ["photos", "photoText"],
  ] as const) {
    const n = blankNote("Tutorial");
    n.title = tr(TOUR[name], lang);
    n.content_md = tr(TOUR[content], lang);
    if (!first) first = n.id;
    statements.push(...insertStatements(n), {
      sql: "INSERT INTO tutorial(note_id,fingerprint) VALUES(?,?)",
      params: [n.id, fingerprint(n)],
    });
  }
  await execBatch(statements);
  return first;
}

const eligible = `n.folder='Tutorial' AND n.kind='note' AND n.updated_at=n.created_at AND n.deleted_at IS NULL AND n.archived=0
 AND n.due_at IS NULL AND n.scheduled_at IS NULL AND n.day IS NULL AND n.priority IS NULL AND n.type_theme IS NULL
 AND NOT EXISTS(SELECT 1 FROM note_revisions WHERE note_id=n.id)
 AND NOT EXISTS(SELECT 1 FROM source_links WHERE source_id=n.id OR note_id=n.id)
 AND NOT EXISTS(SELECT 1 FROM space_nodes WHERE note_id=n.id)
 AND NOT EXISTS(SELECT 1 FROM notes WHERE goal_id=n.id)
 AND NOT EXISTS(SELECT 1 FROM _meta m,json_each(m.value) v WHERE m.key='pinned_notes' AND v.value=n.id)
 AND NOT EXISTS(SELECT 1 FROM messages m,json_each(m.sources) v WHERE v.value=n.id)`;
const linked = `SELECT 1 FROM links l JOIN notes src ON src.id=l.from_note WHERE l.to_title_norm=? AND src.deleted_at IS NULL`;
const available = `FROM notes n JOIN tutorial t ON t.note_id=n.id WHERE ` + eligible;
export async function planTutorial(): Promise<TutorialPlan> {
  const [examples, stat] = await Promise.all([
    exec<Example>("SELECT n.id,n.title,n.content_md,n.created_at,t.fingerprint " + available),
    exec<{
      total: number;
      declared: number;
    }>(`SELECT (SELECT count(*) FROM notes WHERE folder='Tutorial' AND deleted_at IS NULL) AS total,
   EXISTS(SELECT 1 FROM folders WHERE (name='Tutorial' OR name GLOB 'Tutorial/*') AND deleted_at IS NULL) OR EXISTS(SELECT 1 FROM notes WHERE folder GLOB 'Tutorial/*' AND deleted_at IS NULL) AS declared`),
  ]);
  const result: Example[] = [];
  for (const e of examples) {
    if (
      e.fingerprint === fingerprint(e) &&
      !hasNoteDraft(new Set([e.id])) &&
      !(await exec(linked, [normTitle(e.title)])).length
    )
      result.push(e);
  }
  return { examples: result, total: stat[0]!.total, declared: !!stat[0]!.declared };
}

export async function trashTutorial(plan: TutorialPlan) {
  if (hasNoteDraft(new Set(plan.examples.map((e) => e.id)))) throw Error("Unfinished draft");
  const now = Date.now();
  const batch: BatchStatement[] = [];
  for (const e of plan.examples)
    batch.push({
      sql: `UPDATE notes SET deleted_at=?,updated_at=? WHERE id IN (SELECT n.id ${available} AND n.id=? AND n.title=? AND n.content_md=? AND n.created_at=? AND t.fingerprint=? AND NOT EXISTS(${linked})) RETURNING id`,
      params: [now, now, e.id, e.title, e.content_md, e.created_at, e.fingerprint, normTitle(e.title)],
      requireRows: 1,
    });
  if (batch.length) await execBatch(batch);
}
