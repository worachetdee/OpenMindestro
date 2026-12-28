import { dueClock, isTaskLate } from "./task-deadline";
import { exec } from "@/lib/db/client";
import { noteEvent } from "./calendar";
import { weekdayOffset, type Weekday } from "./agenda-time";
import { agendaTitle, type AgendaQuery } from "./agenda-request";
export type AgendaItem = {
  id: string;
  title: string;
  updated_at: number;
  folder: string | null;
  source: "task" | "note" | "event";
  at: number | null;
  end: number | null;
  allDay: boolean;
  priority: "high" | "medium" | "low" | null;
  done: boolean;
  goal: boolean;
  deferred: boolean;
  next: boolean;
};
type Row = Pick<AgendaItem, "id" | "title" | "updated_at" | "folder" | "source" | "at" | "priority"> & {
  minutes: number | null;
  done: number;
  goal: number;
  deferred: number;
  next: number;
};
export function calendarWindow(period: AgendaQuery["period"], now: Date, weekday?: Weekday) {
  const day = (delta: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + delta).getTime();
  const offset =
    period === "weekday" && weekday
      ? weekdayOffset(now, weekday)
      : period === "afterTomorrow"
        ? 2
        : period === "nextWeek"
          ? 7 - ((now.getDay() + 6) % 7)
          : period === "week"
            ? -((now.getDay() + 6) % 7)
            : period === "tomorrow"
              ? 1
              : period === "yesterday"
                ? -1
                : 0;
  const days = period === "week" || period === "nextWeek" ? 7 : period === "twoDays" ? 2 : 1;
  const until = period === "upcoming" ? Number.MAX_SAFE_INTEGER : day(offset + days);
  return { from: day(offset), until, today: day(0), tomorrow: day(1), now: now.getTime() };
}
export async function agendaData(query: AgendaQuery, scopeIds?: readonly string[], clock = new Date()) {
  const window = calendarWindow(query.period, clock, query.weekday);
  const { from, until, today, tomorrow } = window;
  if (scopeIds?.length === 0) return { window, items: [] as AgendaItem[] };
  const { view, subject, part } = query;
  const inPart = (start: number, end: number, allDay: boolean) => {
    if (!part) return true;
    if (allDay) return false;
    const d = new Date(Math.max(from, start));
    const at = (hour: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), hour).getTime();
    const [a, b] = part === "morning" ? [0, 12] : part === "afternoon" ? [12, 17] : [17, 24];
    return (start < at(b) && end > at(a)) || (end > at(24 + a) && until > at(24 + a));
  };
  const events = ["overview", "events", "next", "nextEvent"].includes(view);
  const tasks = view !== "events" && view !== "nextEvent";
  const scope = scopeIds ? "AND n.id IN (SELECT value FROM json_each(?))" : "";
  const params: (string | number)[] = [...(scopeIds ? [JSON.stringify(scopeIds)] : [])];
  const where: string[] = [];
  if (tasks) {
    let filter: string;
    if (view === "status") filter = "1";
    else if (view === "finished") {
      filter = "n.task_status='done' AND n.completed_at>=? AND n.completed_at<?";
      params.push(from, until);
    } else {
      filter = "n.task_status IS NOT 'done'";
      if (subject) filter += " AND n.due_at IS NOT NULL";
      else if (view === "tasks" && query.throughToday) {
        filter += " AND n.due_at<?";
        params.push(tomorrow);
      } else if (view === "undated") filter += " AND n.due_at IS NULL";
      else if (view === "later") {
        filter += " AND (n.due_at IS NULL OR n.due_at>=?)";
        params.push(tomorrow);
      } else if (view === "overdue") {
        filter += " AND n.due_at<?";
        params.push(tomorrow);
      } else if (view !== "open" && !(view === "priorities" && query.period === "upcoming")) {
        const includePast =
          (view === "overview" || view === "next" || view === "priorities") && from === today && !part;
        filter += includePast
          ? " AND (n.due_at IS NULL OR n.due_at<?)"
          : " AND n.due_at>=? AND n.due_at<?";
        if (!includePast) params.push(from);
        params.push(until);
      }
    }
    where.push("(n.kind='task' AND " + filter + ")");
  }
  if (events) {
    where.push(
      subject
        ? "(n.kind='note' AND n.scheduled_at IS NOT NULL)"
        : "(n.kind='note' AND n.scheduled_at<? AND (n.scheduled_at>=? OR n.scheduled_at+max(60,coalesce(n.scheduled_minutes,0))*60000>?))",
    );
    if (!subject) params.push(until, from, from);
  }
  const standalone = events && !scopeIds;
  if (standalone && !subject) params.push(until, from, from);
  const rows = await exec<Row>(
    `
    SELECT n.id, n.title, n.updated_at, n.folder, n.kind AS source,
      CASE WHEN n.kind='note' THEN n.scheduled_at WHEN n.task_status='done' THEN n.completed_at ELSE n.due_at END AS at,
      n.scheduled_minutes AS minutes, n.priority, n.task_status IS 'done' AS done, n.is_goal AS goal,
      EXISTS(SELECT 1 FROM note_tags t WHERE t.note_id=n.id AND t.tag='later') AS deferred,
      EXISTS(SELECT 1 FROM note_tags t WHERE t.note_id=n.id AND t.tag='next') AS "next"
    FROM notes n WHERE n.deleted_at IS NULL AND n.archived=0 ${scope}
      AND (${where.join(" OR ")})
AND NOT EXISTS (SELECT 1 FROM tutorial WHERE note_id=n.id) AND (n.folder IS NULL OR (n.folder!='Templates' AND n.folder NOT LIKE 'Templates/%'))
    ${
      standalone
        ? `UNION ALL
      SELECT id, title, updated_at, NULL, 'event', start_at,
        CASE WHEN all_day=1 THEN 0 WHEN end_at IS NULL THEN 60 ELSE max(15,round((end_at-start_at)/60000.0)) END,
        NULL, 0, 0, 0, 0 FROM events
WHERE source='local' AND deleted_at IS NULL
        ${subject ? "" : "AND start_at<? AND (start_at>=? OR end_at>?)"}`
        : ""
    }
  `,
    params,
  );
  const items: AgendaItem[] = [];
  for (const row of rows) {
    const { id, title, folder, updated_at, source, at, priority } = row;
    if (subject && agendaTitle(title) !== subject) continue;
    if (query.detail?.kind === "title") {
      const term = query.detail.term.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g, "\\$&");
      if (
        !new RegExp("(?<![\\p{L}\\p{N}])" + term + "(?![\\p{L}\\p{N}])", "u").test(agendaTitle(title))
      )
        continue;
    }
    const base = {
      id,
      title,
      folder,
      updated_at,
      source,
      priority,
      done: !!row.done,
      goal: !!row.goal,
      deferred: !!row.deferred,
      next: !!row.next,
    };
    if (source === "task") {
      const allDay = !row.done && (at === null || dueClock(at) === null);
      if (view === "overdue" && !isTaskLate(at, window.now)) continue;
      if (part && (at === null || !inPart(at, at + 1, allDay))) continue;
      items.push({ ...base, at, allDay, end: null });
      continue;
    }
    if (at === null) continue;
    const entry =
      source === "note"
        ? noteEvent({ kind: "note", scheduled_at: at, scheduled_minutes: row.minutes })
        : { start: at, minutes: row.minutes ?? 60, allDay: row.minutes === 0 };
    if (!entry) continue;
    const end = entry.allDay ? null : entry.start + entry.minutes * 60000;
    if (!subject && (end === null ? at < from : end <= from)) continue;
    if ((query.remaining || query.period === "upcoming") && end !== null && end <= window.now) continue;
    if (
      part &&
      query.detail?.kind !== "openings" &&
      query.detail?.kind !== "at" &&
      !inPart(at, end ?? at, entry.allDay)
    )
      continue;
    items.push({ ...base, at, allDay: entry.allDay, end });
  }
  return { window, items };
}
export async function writingData(
  period: AgendaQuery["period"],
  scopeIds?: readonly string[],
  clock = new Date(),
) {
  const window = calendarWindow(period, clock);
  const scope = scopeIds ? "AND n.id IN (SELECT value FROM json_each(?))" : "";
  const notes = await exec<{
    id: string;
    title: string;
    folder: string | null;
    updated_at: number;
    content_md: string;
  }>(
    "SELECT n.id,n.title,n.folder,n.updated_at,substr(n.content_md,1,800) AS content_md FROM notes n " +
      "WHERE n.deleted_at IS NULL AND n.archived=0 AND n.kind='note' AND length(trim(n.content_md))>0 " +
      "AND n.updated_at>=? AND n.updated_at<? AND NOT EXISTS (SELECT 1 FROM tutorial WHERE note_id=n.id) " +
      scope +
      " ORDER BY n.updated_at DESC,n.id LIMIT 7",
    [
      window.from,
      Math.min(window.until, window.now + 1),
      ...(scopeIds ? [JSON.stringify(scopeIds)] : []),
    ],
  );
  return notes;
}
export type AgendaData = Awaited<ReturnType<typeof agendaData>>;
