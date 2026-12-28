import { availableTime } from "./agenda-openings";
import { recordLabel as label } from "./record-label";
import { firstOpening } from "./agenda-interval";
import { conflicting, requestedSlot } from "./agenda-time";
import { agendaWords } from "@/locales/agenda";
import { HTML_LANG, type Lang } from "./i18n";
import { formatTime, type TimeFormat } from "./datetime";
import { type AgendaData, type AgendaItem } from "./agenda-data";
import { type AgendaQuery } from "./agenda-request";
const stamp = (item: AgendaItem) => item.at ?? Infinity;
const urgency = (a: AgendaItem) => (a.priority === "high" ? 2 : a.priority === "medium" ? 1 : 0);
const byTime = (a: AgendaItem, b: AgendaItem) => stamp(a) - stamp(b) || a.id.localeCompare(b.id);
export function renderAgenda(
  query: AgendaQuery,
  data: AgendaData,
  lang: Lang,
  time: TimeFormat,
  scoped: boolean,
) {
  const { view, period } = query;
  const t = agendaWords[lang];
  const {
    items,
    window: { from, until, today, now },
  } = data;
  const short = new Intl.DateTimeFormat(HTML_LANG[lang], { month: "short", day: "numeric" });
  const clock = (value: number) => formatTime(value, lang, time);
  const shown: AgendaItem[] = [];
  const blocks: string[] = [];
  const dated =
    !query.subject && period !== "upcoming" && !["open", "undated", "later", "overdue"].includes(view);
  const isRange = period === "week" || period === "nextWeek" || period === "twoDays";
  const date = isRange ? short.format(from) + " – " + short.format(until - 1) : short.format(from);
  const periodName =
    period === "weekday"
      ? new Intl.DateTimeFormat(HTML_LANG[lang], { weekday: "long" }).format(from)
      : t[period];
  const heading = [
    scoped ? t.scope : "",
    dated ? periodName : "",
    query.part ? t[query.part] : "",
    dated ? date : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const tasks = items
    .filter((x) => x.source === "task")
    .sort(
      (a, b) =>
        Number(a.deferred) - Number(b.deferred) ||
        Number(b.next) - Number(a.next) ||
        urgency(b) - urgency(a) ||
        byTime(a, b),
    );
  const events = items
    .filter((x) => x.source !== "task")
    .sort((a, b) => Number(b.allDay) - Number(a.allDay) || byTime(a, b));
  const expired = (x: AgendaItem) => x.at !== null && (x.at < today || (!x.allDay && x.at < now));
  const past = tasks.filter(expired);
  const scheduled = events.filter((x) => !x.allDay && x.end! > now);
  const current = scheduled.find((x) => x.at! <= now);
  const future = scheduled.find((x) => x.at! > now);
  const repeated = new Set<string>(),
    seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.title)) repeated.add(item.title);
    seen.add(item.title);
  }
  function line(item: AgendaItem) {
    shown.push(item);
    const { at, end, allDay } = item;
    const parts: string[] = [];
    if (at !== null) {
      const showDay = !dated || isRange || at < from;
      if (showDay)
        parts.push(
          new Date(at).getFullYear() === new Date(today).getFullYear()
            ? short.format(at)
            : new Intl.DateTimeFormat(HTML_LANG[lang], {
                year: "numeric",
                month: "short",
                day: "numeric",
              }).format(at),
        );
      if (!allDay) {
        const endDay = end !== null && new Date(at).toDateString() !== new Date(end).toDateString();
        const span = end === null ? "" : "–" + (endDay ? short.format(end) + " " : "") + clock(end);
        parts.push(clock(at) + span);
      } else if (item.source !== "task") parts.push(t.allDay);
    } else if (view === "open" || view === "next") parts.push(t.undated);
    parts.push(label(item.title) || t.untitled);
    if (repeated.has(item.title) && item.folder) parts.push(label(item.folder));
    if (item.goal) parts.push(t.goal);
    if (item.priority === "high") parts.push(t.high);
    if (item.deferred) parts.push(t.deferred);
    return "- " + parts.join(" · ");
  }
  function group(name: string, list: AgendaItem[], limit = query.brief ? 3 : 10) {
    if (!list.length) return;
    const lines = list.slice(0, limit).map(line);
    if (list.length > limit) lines.push(t.more.replace("{n}", String(list.length - limit)));
    const count = query.count ? " · " + list.length : "";
    blocks.push("**" + name + count + "**\n\n" + lines.join("\n"));
  }
  let empty = t.empty;
  const detail = query.detail;
  if (detail?.kind === "openings") {
    const result = availableTime(detail, query.part, data.window, events);
    if (!result) empty = t.clarifyTime;
    else {
      const { bounds, slots, elapsed } = result;
      const hours = clock(bounds.start) + "–" + clock(bounds.end);
      const title = detail.fit ? t.options.replace("{n}", String(detail.fit)) : t.openTimes;
      const limit = query.brief ? 3 : 8;
      const choices = slots.slice(0, limit).map((option) => ({
        ...option,
        label:
          (isRange ? short.format(option.start) + " · " : "") +
          clock(option.start) +
          "–" +
          clock(option.end),
      }));
      const lines = choices.map((choice) => "- " + choice.label);
      if (slots.length > limit) lines.push(t.more.replace("{n}", String(slots.length - limit)));
      if (!slots.length)
        lines.push(
          elapsed ? t.elapsed : detail.fit ? t.noOpening.replace("{n}", String(detail.fit)) : t.noGaps,
        );
      blocks.push("**" + title + " · " + hours + "**\n\n" + lines.join("\n"));
      group(
        t.allDay,
        events.filter((event) => event.allDay),
      );
    }
  } else if (detail?.kind === "at" || detail?.kind === "clarify") {
    const slot = detail.kind === "at" && requestedSlot(from, detail);
    if (!slot) empty = t.clarifyTime;
    else {
      const { start, end } = slot;
      const range = clock(start) + (end > start ? "–" + clock(end) : "");
      const busy = events.filter(
        (e) => !e.allDay && e.at! < (end > start ? end : start + 1) && e.end! > start,
      );
      if (detail.kind === "at" && detail.fit) {
        const gap = firstOpening(busy, start, end, detail.fit);
        if (gap)
          blocks.push(
            clock(gap.start) +
              "–" +
              clock(gap.end) +
              " · " +
              t.opening.replace("{n}", String(detail.fit)),
          );
        else {
          blocks.push(range + " · " + t.noOpening.replace("{n}", String(detail.fit)));
          group(t.busy, busy);
        }
      } else if (busy.length) group(range + " · " + t.busy, busy);
      else blocks.push(range + " · " + t.free);
      group(
        t.allDay,
        events.filter((e) => e.allDay),
      );
    }
  } else if (detail?.kind === "conflicts") {
    group(t.clashes, conflicting(events, from, until));
    empty = t.noClashes;
  } else if (detail?.kind === "title") {
    const filter = t.titleFilter.replace("{term}", () => label(detail.term));
    group(filter, events);
    empty = filter + " · " + t.noMatch;
  } else if (view === "status") {
    group(
      t.open,
      tasks.filter((task) => !task.done),
    );
    group(
      t.finished,
      tasks.filter((task) => task.done),
    );
    empty = t.noMatchingTask;
  } else if (query.subject) {
    group(t.tasks, tasks.sort(byTime));
    group(t.events, events.sort(byTime));
  } else
    switch (view) {
      case "events":
        empty = t.noEvents;
        group(t.events, events);
        break;
      case "nextDeadline": {
        empty = t.noTasks;
        const next = tasks
          .filter((x) => x.at !== null && !expired(x))
          .sort((a, b) => {
            const due = (item: AgendaItem) => {
              const d = new Date(item.at!);
              return item.allDay
                ? new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() - 1
                : item.at!;
            };
            return due(a) - due(b);
          })[0];
        if (next) group(t.tasks, [next]);
        break;
      }
      case "nextEvent":
        empty = t.noNextEvent;
        if (current) group(t.current, [current]);
        if (future) {
          const minutes = Math.ceil((future.at! - now) / 60000);
          const suffix =
            detail?.kind === "until" ? " · " + t.startsIn.replace("{n}", String(minutes)) : "";
          group(t.nextEvent + suffix, [future]);
        }
        break;
      case "priorities": {
        const ranked = tasks
          .filter((item) => !item.deferred)
          .sort((a, b) => {
            const rank = (t: AgendaItem) =>
              t.next ? 0 : t.at !== null && t.at < data.window.tomorrow ? 1 : 2;
            return rank(a) - rank(b) || urgency(b) - urgency(a) || byTime(a, b);
          });
        empty = t.noPriority;
        group(t.priorities, ranked.slice(0, query.priorityLimit ?? 3));
        break;
      }
      case "next": {
        empty = t.noNext;
        if (current) group(t.current, [current]);
        const pick = tasks.find((x) => x.at !== null && !x.deferred) ?? tasks.find((x) => !x.deferred);
        if (pick) group(t.next, [pick]);
        if (future) group(t.nextEvent, [future]);
        break;
      }
      case "overdue":
        empty = t.noOverdue;
        group(t.overdue, past);
        break;
      case "open":
        empty = t.noOpen;
        group(t.open, tasks);
        break;
      case "undated":
        empty = t.noUndated;
        group(t.undated, tasks);
        break;
      case "later":
        empty = t.noLater;
        group(t.later, tasks.filter((x) => x.at !== null).sort(byTime));
        group(
          t.undated,
          tasks.filter((x) => x.at === null),
        );
        break;
      case "finished":
        empty = t.noFinished;
        group(t.finished, tasks.sort(byTime));
        break;
      case "tasks":
        empty = t.noTasks;
        group(t.tasks, query.throughToday ? tasks.filter((x) => !expired(x)) : tasks);
        if (query.throughToday) group(t.overdue, past);
        break;
      case "overview": {
        const includeOverdue = from === today;
        group(
          t.tasks,
          tasks.filter((x) => x.at !== null && (!includeOverdue || !expired(x))),
        );
        group(t.events, events);
        if (includeOverdue) group(t.overdue, past);
        if (includeOverdue && !blocks.length) {
          blocks.push(t.empty);
          group(
            t.undated,
            tasks.filter((x) => x.at === null && !x.deferred),
            3,
          );
        }
        break;
      }
    }
  const text = [heading, ...(blocks.length ? blocks : [empty])].filter(Boolean).join("\n\n");
  return { text, shown };
}
