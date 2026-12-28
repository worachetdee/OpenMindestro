import { agendaRequest, resolveAgenda } from "./agenda-request";
import { agendaData, writingData } from "./agenda-data";
import { renderAgenda } from "./agenda";
import { readTimeFormat } from "./datetime";
import { exec, execBatch, type BatchStatement } from "./db/client";
import type { Provider } from "./providers";
import { newId } from "./id";
import { recordLabel } from "./record-label";
import { type Lang, tr } from "./i18n";
import { CHAT } from "@/locales/chat";
import { snippet } from "./text";

export type Change = {
  message_id: string;
  note_id: string;
  subject: string;
  note_version: number;
  original_stage: string | null;
  action: "complete" | "reschedule";
  before_value: number | null;
  after_value: number | null;
  status: "pending" | "dismissed" | "applied" | "undone";
  updated_at: number;
};
type Proposal = Omit<Change, "message_id" | "status" | "updated_at">;
export type Message = {
  id: string;
  conversation_id: string;
  role: "local" | "model" | "user";
  body: string;
  sources: string;
  created_at: number;
};
type Answer = { body: string; sources: string[]; proposal?: Proposal };
export type Conversation = { id: string; title: string };

export function activity() {
  return exec<Change & { conversation_id: string }>(
    "SELECT d.*,m.conversation_id FROM decisions d JOIN messages m ON m.id=d.message_id ORDER BY d.updated_at DESC,d.rowid DESC",
  );
}
export function readChat(id: string) {
  return exec<Message>("SELECT * FROM messages WHERE conversation_id=? ORDER BY rowid", [id]);
}
export function conversations() {
  return exec<Conversation>(
    "SELECT c.id,c.title FROM conversations c JOIN messages m ON m.conversation_id=c.id GROUP BY c.id ORDER BY max(m.rowid) DESC",
  );
}
export function deleteChat(id: string) {
  return execBatch([
    {
      sql: "SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM decisions d JOIN messages m ON m.id=d.message_id WHERE m.conversation_id=? AND d.status='pending')",
      params: [id],
      requireRows: 1,
    },
    { sql: "DELETE FROM conversations WHERE id=?", params: [id] },
  ]);
}

function parseChange(question: string) {
  const clean = question
    .trim()
    .replace(/^(?:please |can you |could you )+/i, "")
    .replace(/[.!?。]+$/u, "")
    .trim();
  const move = /^(?:move|reschedule|postpone) (.+?) (?:to|for) (tomorrow|today)$/i.exec(clean);
  const complete =
    /^(?:complete|finish|check off)\s+(.+)$/i.exec(clean) ??
    /^mark (.+?) (?:as )?(?:complete|done|finished)$/i.exec(clean) ??
    /^(.+?)を完了(?:にする|にして)?$/u.exec(clean) ??
    /^(?:完成|เสร็จสิ้น)\s*(.+)$/u.exec(clean);
  const name = (move ?? complete)?.[1]
    ?.replace(/^(?:the|my|task)\s+/i, "")
    .replace(/^[“"「]|[”"」]$/g, "")
    .trim();
  if (!name) return;
  return { name, day: move?.[2]?.toLowerCase() };
}
const normalize = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, " ")
    .trim();
async function proposal(input: { name: string; day?: string }, lang: Lang): Promise<Answer> {
  const tasks = await exec<{
    id: string;
    title: string;
    updated_at: number;
    stage: string | null;
    due_at: number | null;
  }>(
    "SELECT n.id,n.title,n.updated_at,n.due_at,m.value AS stage FROM notes n LEFT JOIN _meta m ON m.key='task_board:v1:task:'||n.id WHERE n.kind='task' AND n.deleted_at IS NULL AND n.archived=0 AND n.task_status='open' AND n.completed_at IS NULL AND n.id NOT IN (SELECT note_id FROM tutorial) ORDER BY n.updated_at DESC",
  );
  const name = normalize(input.name);
  const exact = tasks.filter((n) => normalize(n.title) === name);
  const matches = !name
    ? []
    : exact.length
      ? exact
      : tasks.filter((n) => (" " + normalize(n.title) + " ").includes(" " + name + " "));
  if (matches.length !== 1)
    return {
      body: tr(matches.length ? CHAT.ambiguous : CHAT.missing, lang),
      sources: matches.slice(0, 5).map((n) => n.id),
    };
  const n = matches[0]!;
  const next = new Date(),
    old = n.due_at === null ? null : new Date(n.due_at);
  next.setDate(next.getDate() + (input.day === "tomorrow" ? 1 : 0));
  next.setHours(old?.getHours() ?? 12, old?.getMinutes() ?? 0, 0, 0);
  if (input.day && n.due_at === next.getTime())
    return { body: tr(CHAT.sameDate, lang), sources: [n.id] };
  return {
    body: tr(CHAT.check, lang),
    sources: [n.id],
    proposal: {
      action: input.day ? "reschedule" : "complete",
      note_id: n.id,
      subject: n.title,
      note_version: n.updated_at,
      original_stage: n.stage,
      before_value: input.day ? n.due_at : null,
      after_value: input.day ? next.getTime() : null,
    },
  };
}

// Keep scheduled work and changes on the verifiable, reviewable path,
// including when the user has chosen a generative model.
export function workspaceRequest(question: string, previous: string[]) {
  if (parseChange(question)) return true;
  const req = agendaRequest(question, previous[0], previous[1]);
  return (
    !!(req?.recap || (req && resolveAgenda(req))) ||
    /^(?:find|search|look up|show) (?:my )?notes?\b/i.test(question)
  );
}

export async function answerFromWorkspace(
  question: string,
  previous: string[],
  lang: Lang,
): Promise<Answer> {
  const change = parseChange(question);
  if (change) return proposal(change, lang);
  const req = agendaRequest(question, previous[0], previous[1]);
  if (req?.recap) {
    const notes = await writingData(req.period ?? "today");
    return {
      body:
        notes
          .map((n) => "**" + recordLabel(n.title) + "**\n" + recordLabel(snippet(n.content_md)))
          .join("\n\n") || tr(CHAT.noWriting, lang),
      sources: notes.map((n) => n.id),
    };
  }
  const query = req && resolveAgenda(req);
  if (query) {
    const { text, shown } = renderAgenda(query, await agendaData(query), lang, readTimeFormat(), false);
    return {
      body: text,
      sources: [...new Set(shown.filter((item) => item.source !== "event").map((item) => item.id))],
    };
  }
  const terms = [
    ...new Set(
      normalize(question)
        .split(" ")
        .filter(
          (s) =>
            s.length > 1 &&
            !/^(search|find|tell|me|about|show|for|notes?|the|my|look|up|what|is|in|on|do|where|of|with|and|our|did|we|have)$/.test(
              s,
            ),
        ),
    ),
  ].slice(0, 8);
  const hits = terms.length
    ? await exec<{ id: string; title: string; body: string }>(
        `SELECT n.id,n.title,substr(n.content_md,1,400) AS body,
  sum(CASE WHEN instr(lower(n.title),term.value)>0 THEN 4 ELSE 1 END) AS relevance
  FROM notes n JOIN json_each(?) term
  WHERE n.deleted_at IS NULL AND n.archived=0 AND (instr(lower(n.title),term.value)>0 OR instr(lower(n.content_md),term.value)>0)
  GROUP BY n.id ORDER BY relevance DESC,n.updated_at DESC LIMIT 5`,
        [JSON.stringify(terms)],
      )
    : [];
  return {
    body:
      hits
        .map(
          (n) =>
            "**" +
            recordLabel(n.title || tr(CHAT.untitled, lang)) +
            "**\n" +
            recordLabel(snippet(n.body)),
        )
        .join("\n\n") || tr(CHAT.help, lang),
    sources: hits.map((n) => n.id),
  };
}

export async function saveExchange(
  id: string,
  first: boolean,
  question: string,
  answer: Answer,
  model: boolean,
  provider?: Provider,
) {
  const now = Date.now(),
    reply = model && provider ? `api-${provider}-${newId()}` : newId();
  const stmts: BatchStatement[] = [];
  if (first)
    stmts.push({
      sql: "INSERT INTO conversations(id,title,created_at) VALUES(?,?,?)",
      params: [id, question.slice(0, 90), now],
    });
  stmts.push({
    sql: "INSERT INTO messages(id,conversation_id,role,body,sources,created_at) VALUES(?,?,'user',?,'[]',?),(?,?,?,?,?,?)",
    params: [
      newId(),
      id,
      question,
      now,
      reply,
      id,
      model ? "model" : "local",
      answer.body,
      JSON.stringify(answer.sources),
      now,
    ],
  });
  const p = answer.proposal;
  if (p && !model)
    stmts.push({
      sql: `INSERT INTO decisions(message_id,note_id,subject,note_version,action,before_value,after_value,original_stage,status,updated_at)
 VALUES(?,?,?,?,?,?,?,?,'pending',?)`,
      params: [
        reply,
        p.note_id,
        p.subject,
        p.note_version,
        p.action,
        p.before_value,
        p.after_value,
        p.original_stage,
        now,
      ],
    });
  await execBatch(stmts);
}

// The same transaction checks the reviewed version, the task, and its lane.
// A repeated click or a concurrent change rolls back the entire decision.
export async function resolveChange(p: Change, next: "dismissed" | "applied" | "undone") {
  const undo = next === "undone",
    complete = p.action === "complete";
  const version = undo ? p.updated_at : p.note_version;
  const now = Math.max(Date.now(), version + 1, p.updated_at + 1);
  const key = "task_board:v1:task:" + p.note_id;
  const batch: BatchStatement[] = [
    {
      sql: `UPDATE decisions SET status=?,updated_at=? WHERE message_id=? AND status=? AND updated_at=? AND note_id=? AND action=? AND subject=?
   AND note_version=? AND before_value IS ? AND after_value IS ? AND original_stage IS ? RETURNING message_id`,
      params: [
        next,
        now,
        p.message_id,
        undo ? "applied" : "pending",
        p.updated_at,
        p.note_id,
        p.action,
        p.subject,
        p.note_version,
        p.before_value,
        p.after_value,
        p.original_stage,
      ],
      requireRows: 1,
    },
  ];
  if (next !== "dismissed") {
    const stage = complete && undo ? null : p.original_stage;
    batch.push({
      sql: `SELECT id FROM notes WHERE id=? AND kind='task' AND deleted_at IS NULL AND archived=0 AND updated_at=? AND title=?
    AND task_status=? AND completed_at IS ? AND (SELECT value FROM _meta WHERE key=?) IS ?`,
      params: [
        p.note_id,
        version,
        p.subject,
        undo && complete ? "done" : "open",
        undo && complete ? version : null,
        key,
        stage,
      ],
      requireRows: 1,
    });
    if (p.original_stage !== null)
      batch.push({
        sql: "SELECT 1 FROM _meta,json_each(_meta.value) AS col WHERE _meta.key='task_board:v1:columns' AND json_extract(col.value,'$.id')=?",
        params: [p.original_stage],
        requireRows: 1,
      });
    if (complete) {
      batch.push({
        sql: "UPDATE notes SET task_status=?,completed_at=?,updated_at=? WHERE id=? RETURNING id",
        params: [undo ? "open" : "done", undo ? null : now, now, p.note_id],
        requireRows: 1,
      });
      if (p.original_stage !== null)
        batch.push(
          undo
            ? { sql: "INSERT INTO _meta(key,value) VALUES(?,?)", params: [key, p.original_stage] }
            : { sql: "DELETE FROM _meta WHERE key=?", params: [key] },
        );
    } else
      batch.push({
        sql: "UPDATE notes SET due_at=?,updated_at=? WHERE id=? AND due_at IS ? RETURNING id",
        params: [
          undo ? p.before_value : p.after_value,
          now,
          p.note_id,
          undo ? p.after_value : p.before_value,
        ],
        requireRows: 1,
      });
  }
  await execBatch(batch);
}
