"use client";
import { useRouter } from "@/lib/router";
import { useEffect, useMemo, useRef, useState } from "react";
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from "react";
import { AppGate } from "@/components/AppGate";
import { ContextMenu, useNoteMenu, type ContextMenuItem } from "@/components/ContextMenu";
import { NoteDrawer } from "@/components/NoteDrawer";
import { PixelIcon } from "@/components/PixelIcon";
import { WorkIcon, WorkTypeIcon } from "@/components/WorkIcon";
import { TabPage } from "@/components/TabPage";
import { Button } from "@/components/ui/Button";
import { useSchedule } from "@/components/useSchedule";
import {
  EVENT_SNAP,
  allDayOn,
  clockOn,
  eventTouches,
  halfHourSlot,
  minuteOfDay,
  moveToDay,
  noteEvent,
  shiftEvent,
  snapMinutes,
  timedOn,
  type EventTime,
  type SchedulePatch,
} from "@/lib/calendar";
import { insertCalendarNote, listEventsBetween, type CorpusNote, type EventRow } from "@/lib/corpus";
import { discardCalendarDraft, saveCalendarDraft, useCalendarDrafts } from "@/lib/calendar-drafts";
import { newId } from "@/lib/id";
import { dueClock, formatHour, formatTime, useDatetime } from "@/lib/datetime";
import { HTML_LANG, useLang, useT } from "@/lib/i18n";
import { useCorpus } from "@/lib/store";
import { BTN, SCROLL } from "@/lib/ui";
import { APPS } from "@/locales/apps";
import { EDITOR } from "@/locales/editor";
type CalendarDraft = {
  id: string;
  day: Date;
  minute: number | null;
  text: string;
  schedule: SchedulePatch;
};
type Level = "day" | "week" | "month" | "year";
const LEVEL_KEY = "om-calendar-level";
interface DayEntry {
  key: string;
  label: string;
  noteId: string | null;
  done: boolean;
  isEvent: boolean;
  isGoal: boolean;
  at: number;
  allDay: boolean;
  minutes: number;
  contBefore: boolean;
  contAfter: boolean;
  due?: boolean;
  event?: EventTime;
  row?: EventRow;
}
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const keyDay = (key: string | undefined): Date | null => {
  const [y, m, d] = (key ?? "").split("-").map(Number);
  return Number.isInteger(y) && Number.isInteger(m) && Number.isInteger(d)
    ? new Date(y!, m!, d!)
    : null;
};
const NARROW = 520;
const WEEK_COL_MIN = "6rem";
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const startOfWeek = (d: Date) => {
  const s = startOfDay(d);
  s.setDate(s.getDate() - ((s.getDay() + 6) % 7));
  return s;
};
const monthSweep = (y: number, m: number): Date[] => {
  const lead = (new Date(y, m, 1).getDay() + 6) % 7;
  const from = new Date(y, m, 1 - lead);
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(from);
    d.setDate(from.getDate() + i);
    return d;
  });
};
const HOUR_H = 44;
const WEEK_COLS = "3.25rem repeat(7, minmax(0, 1fr))";
const WEEK_LANES = 2;
export function seatBlocks(
  spans: {
    start: number;
    end: number;
  }[],
  cap: number,
): {
  lane: number[];
  breadth: number[];
  hidden: boolean[];
  folds: {
    start: number;
    count: number;
  }[];
} {
  const lane = new Array<number>(spans.length).fill(0);
  const breadth = new Array<number>(spans.length).fill(1);
  const hidden = new Array<boolean>(spans.length).fill(false);
  const folds: {
    start: number;
    count: number;
  }[] = [];
  let clusterFrom = 0;
  let laneEnd: number[] = [];
  let reach = -Infinity;
  const close = (endIdx: number) => {
    const used = Math.max(1, Math.min(laneEnd.length, cap));
    let count = 0;
    let at = Infinity;
    for (let j = clusterFrom; j < endIdx; j += 1) {
      breadth[j] = used;
      if ((lane[j] ?? 0) >= cap) {
        hidden[j] = true;
        count += 1;
        at = Math.min(at, spans[j]?.start ?? at);
      }
    }
    if (count > 0) folds.push({ start: at, count });
  };
  spans.forEach((span, i) => {
    if (i > 0 && span.start >= reach) {
      close(i);
      clusterFrom = i;
      laneEnd = [];
      reach = -Infinity;
    }
    let seat = laneEnd.findIndex((end) => end <= span.start);
    if (seat === -1) seat = laneEnd.push(span.end) - 1;
    else laneEnd[seat] = span.end;
    lane[i] = seat;
    reach = Math.max(reach, span.end);
  });
  close(spans.length);
  return { lane, breadth, hidden, folds };
}
const GRAIN = {
  day: { cell: "min-h-9 h-9", cap: 99 },
  week: { cell: "h-64", cap: 7 },
  month: { cell: "h-24", cap: 2 },
  year: { cell: "h-24", cap: 0 },
} as const;
function CalendarBody() {
  const t = useT(APPS);
  const te = useT(EDITOR);
  const { update, warning, setFailed } = useSchedule();
  const lang = useLang();
  const router = useRouter();
  const { notes, open, version, refresh } = useCorpus();
  const now = new Date();
  const [level, setLevel] = useState<Level>("month");
  const [anchor, setAnchor] = useState<Date>(() => startOfDay(new Date()));
  const [events, setEvents] = useState<EventRow[]>([]);
  const [draft, setDraft] = useState<CalendarDraft | null>(null);
  const unsaved = useCalendarDrafts();
  const [drag, setDrag] = useState<{
    id: string;
    start: number;
    minutes: number;
  } | null>(null);
  const dragged = useRef(0);
  const [carry, setCarry] = useState<string | null>(null);
  const [dropKey, setDropKey] = useState<string | null>(null);
  const [menu, setMenu] = useState<{
    x: number;
    y: number;
    note: CorpusNote;
  } | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const read = () => setNarrow(el.getBoundingClientRect().width < NARROW);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [, setMinute] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setMinute((v) => v + 1), 60000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(LEVEL_KEY);
      if (saved === "day" || saved === "week" || saved === "year") {
        setLevel(saved);
      }
    } catch {}
  }, []);
  const pickLevel = (next: Level) => {
    setLevel(next);
    try {
      localStorage.setItem(LEVEL_KEY, next);
    } catch {}
  };
  const span = useMemo(() => {
    const y = anchor.getFullYear();
    const m = anchor.getMonth();
    if (level === "day") {
      const from = startOfDay(anchor);
      return { from, to: new Date(y, m, anchor.getDate() + 1) };
    }
    if (level === "week") {
      const from = startOfWeek(anchor);
      const to = new Date(from);
      to.setDate(from.getDate() + 7);
      return { from, to };
    }
    if (level === "year") {
      return { from: new Date(y, 0, 1), to: new Date(y + 1, 0, 1) };
    }
    const first = new Date(y, m, 1);
    const from = new Date(y, m, 1 - ((first.getDay() + 6) % 7));
    const to = new Date(from);
    to.setDate(from.getDate() + 42);
    return { from, to };
  }, [anchor, level]);
  const spanFrom = span.from.getTime();
  const spanTo = span.to.getTime();
  useEffect(() => {
    let dead = false;
    void listEventsBetween(spanFrom, spanTo).then((rows) => {
      if (!dead) setEvents(rows);
    });
    return () => {
      dead = true;
    };
  }, [spanFrom, spanTo, version]);
  const entries = useMemo(() => {
    const map = new Map<string, DayEntry[]>();
    const add = (
      base: Omit<DayEntry, "at" | "minutes" | "contBefore" | "contAfter">,
      start: number,
      minutes: number,
    ) => {
      const end = start + Math.max(1, minutes) * 60000;
      let cursor = startOfDay(new Date(Math.max(start, spanFrom)));
      while (cursor.getTime() < spanTo) {
        const dayStart = cursor.getTime();
        const next = new Date(cursor);
        next.setDate(cursor.getDate() + 1);
        const dayEnd = next.getTime();
        if (dayStart >= end) break;
        const from = Math.max(start, dayStart);
        const to = Math.min(end, dayEnd);
        const k = dayKey(cursor);
        const seg: DayEntry = {
          ...base,
          key: `${base.key}@${k}`,
          at: from,
          minutes: Math.max(1, Math.round((to - from) / 60000)),
          contBefore: from > start,
          contAfter: to < end,
        };
        const list = map.get(k);
        if (list) list.push(seg);
        else map.set(k, [seg]);
        cursor = next;
      }
    };
    for (const ev of events) {
      add(
        {
          key: `e-${ev.id}`,
          label: ev.title || "—",
          noteId: null,
          done: false,
          isEvent: true,
          isGoal: false,
          allDay: ev.all_day === 1,
          row: ev,
        },
        ev.start_at,
        ev.end_at ? Math.max(15, Math.round((ev.end_at - ev.start_at) / 60000)) : 60,
      );
    }
    for (const n of notes) {
      if (n.kind !== "task" || !n.due_at) continue;
      if (n.due_at < spanFrom || n.due_at >= spanTo) continue;
      add(
        {
          key: `s-${n.id}`,
          label: n.title || "—",
          noteId: n.id,
          done: n.task_status === "done",
          isEvent: false,
          isGoal: n.is_goal === 1,
          allDay: dueClock(n.due_at) === null,
          due: true,
        },
        n.due_at,
        0,
      );
    }
    for (const n of notes) {
      let ev = noteEvent(n);
      if (!ev) continue;
      if (drag && drag.id === n.id) {
        ev = { start: drag.start, minutes: drag.minutes, allDay: false };
      }
      if (!eventTouches(ev, spanFrom, spanTo)) continue;
      add(
        {
          key: `n-${n.id}`,
          label: n.title || "—",
          noteId: n.id,
          done: false,
          isEvent: true,
          isGoal: false,
          allDay: ev.allDay,
          event: ev,
        },
        ev.start,
        ev.allDay ? 0 : ev.minutes,
      );
    }
    for (const list of map.values()) list.sort((a, b) => a.at - b.at);
    return map;
  }, [events, notes, spanFrom, spanTo, drag]);
  const total = useMemo(() => {
    let n = 0;
    for (const list of entries.values()) n += list.length;
    return n;
  }, [entries]);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const preview = previewId ? (notes.find((n) => n.id === previewId) ?? null) : null;
  const pickEntry = (e: DayEntry, d: Date) => {
    if (e.noteId) setPreviewId(e.noteId);
    else if (e.row?.source === "local") void adopt(e.row);
    else drillTo(d, "day");
  };
  const adopting = useRef(new Set<string>());
  const adopt = async (row: EventRow) => {
    if (adopting.current.has(row.id)) return;
    adopting.current.add(row.id);
    try {
      setFailed(false);
      const id = newId();
      const start = new Date(row.start_at);
      await insertCalendarNote(
        id,
        row.title,
        row.all_day === 1
          ? allDayOn(start)
          : {
              scheduled_at: row.start_at,
              scheduled_minutes: row.end_at
                ? Math.max(EVENT_SNAP, Math.round((row.end_at - row.start_at) / 60000))
                : 60,
            },
        row,
      );
      setEvents((rows) => rows.filter((event) => event.id !== row.id));
      setPreviewId(id);
    } catch {
      setFailed(true);
    } finally {
      await refresh().catch(() => setFailed(true));
      adopting.current.delete(row.id);
    }
  };
  const openNote = (id: string) => {
    open(id);
    router.push("/write");
  };
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const startDraft = (day: Date, minute: number | null) => {
    if (Date.now() - dragged.current < 300) return;
    const schedule = minute === null ? allDayOn(day) : timedOn(day, minute);
    if (!schedule) {
      setFailed("clock");
      return;
    }
    setFailed(false);
    setDraft({ id: newId(), day: startOfDay(day), minute, text: "", schedule });
  };
  const saveDraft = async (d: Pick<CalendarDraft, "id" | "text" | "schedule">) => {
    if (await saveCalendarDraft(d)) await refresh().catch(() => setFailed(true));
  };
  const commitDraft = async () => {
    const d = draftRef.current;
    draftRef.current = null;
    setDraft(null);
    if (d?.text.trim()) await saveDraft(d);
  };
  const draftField = (className: string) => (
    <input
      autoFocus
      data-calendar-new-input
      value={draft?.text ?? ""}
      onChange={(e) => {
        const text = e.target.value;
        setDraft((d) => (d ? { ...d, text } : d));
      }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
        if (e.key === "Enter") {
          e.preventDefault();
          void commitDraft();
        } else if (e.key === "Escape") {
          e.stopPropagation();
          draftRef.current = null;
          setDraft(null);
        }
      }}
      onBlur={() => void commitDraft()}
      placeholder={t("eventPlaceholder")}
      aria-label={t("newEvent")}
      className={className}
    />
  );
  const draftOn = (d: Date, allDay: boolean) =>
    draft !== null && (draft.minute === null) === allDay && dayKey(draft.day) === dayKey(d);
  const onGround = (target: EventTarget) =>
    !(target as HTMLElement).closest("button, input, [data-calendar-entry]");
  const newFromHeader = () => {
    const today = startOfDay(new Date());
    const day =
      level === "month" && narrow
        ? anchor
        : today.getTime() >= spanFrom && today.getTime() < spanTo
          ? today
          : anchor;
    if (level === "week") {
      const at = new Date();
      const next = Math.ceil((at.getHours() * 60 + at.getMinutes() + 1) / 60) * 60;
      return startDraft(day, Math.min(23 * 60, next));
    }
    if (level === "year") drillTo(day, "day");
    startDraft(day, null);
  };
  const cancelDrag = useRef<(() => void) | null>(null);
  useEffect(() => () => cancelDrag.current?.(), [level, spanFrom]);
  const trackPointer = (
    pointerId: number,
    move: (event: PointerEvent) => void,
    drop: (event: PointerEvent) => void,
  ) => {
    cancelDrag.current?.();
    const listeners = new AbortController();
    const stop = () => {
      listeners.abort();
      cancelDrag.current = null;
    };
    const cancel = () => {
      stop();
      setDrag(null);
      setCarry(null);
      setDropKey(null);
    };
    cancelDrag.current = cancel;
    const options = { signal: listeners.signal };
    window.addEventListener(
      "pointermove",
      (e) => {
        if (e.pointerId === pointerId) move(e);
      },
      options,
    );
    window.addEventListener(
      "pointerup",
      (e) => {
        if (e.pointerId !== pointerId) return;
        stop();
        drop(e);
      },
      options,
    );
    window.addEventListener(
      "pointercancel",
      (e) => {
        if (e.pointerId === pointerId) cancel();
      },
      options,
    );
    window.addEventListener("blur", cancel, options);
    window.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "Escape") cancel();
      },
      options,
    );
  };
  const beginDrag = (ev: ReactPointerEvent<HTMLElement>, entry: DayEntry, mode: "move" | "resize") => {
    const origin = entry.event;
    const id = entry.noteId;
    const note = notes.find((n) => n.id === id);
    if (!origin || !id || !note || ev.pointerType === "touch" || ev.button !== 0) return;
    ev.stopPropagation();
    const column = ev.currentTarget.closest<HTMLElement>("[data-calendar-column]");
    const colW = column?.getBoundingClientRect().width ?? 0;
    const x0 = ev.clientX;
    const y0 = ev.clientY;
    let moved = false;
    let last: SchedulePatch | null = null;
    const onMove = (m: PointerEvent) => {
      const dx = m.clientX - x0;
      const dy = m.clientY - y0;
      if (!moved && Math.hypot(dx, dy) < 4) return;
      moved = true;
      const by = snapMinutes((dy / HOUR_H) * 60);
      last =
        mode === "resize"
          ? {
              scheduled_at: origin.start,
              scheduled_minutes: Math.max(EVENT_SNAP, origin.minutes + by),
            }
          : shiftEvent(origin, colW > 0 ? Math.round(dx / colW) : 0, by);
      if (!last) {
        setDrag(null);
        return;
      }
      setDrag({
        id,
        start: last.scheduled_at ?? origin.start,
        minutes: last.scheduled_minutes ?? origin.minutes,
      });
    };
    const onUp = (m: PointerEvent) => {
      if (!moved) return;
      dragged.current = Date.now();
      const band =
        mode === "move"
          ? keyDay(
              document
                .elementFromPoint(m.clientX, m.clientY)
                ?.closest<HTMLElement>("[data-calendar-band]")?.dataset.calendarBand,
            )
          : null;
      void update(note, band ? allDayOn(band) : last).finally(() => setDrag(null));
    };
    trackPointer(ev.pointerId, onMove, onUp);
  };
  const beginCarry = (ev: ReactPointerEvent<HTMLElement>, entry: DayEntry) => {
    const note = entry.noteId ? notes.find((n) => n.id === entry.noteId) : undefined;
    if (!note || ev.pointerType === "touch" || ev.button !== 0) return;
    const x0 = ev.clientX;
    const y0 = ev.clientY;
    let moved = false;
    const under = (m: PointerEvent) => document.elementFromPoint(m.clientX, m.clientY);
    const onMove = (m: PointerEvent) => {
      if (!moved && Math.hypot(m.clientX - x0, m.clientY - y0) < 4) return;
      moved = true;
      setCarry(entry.key);
      const over = under(m);
      setDropKey(
        over?.closest<HTMLElement>("[data-calendar-drop]")?.dataset.calendarDrop ??
          over?.closest<HTMLElement>("[data-calendar-column]")?.dataset.calendarColumn ??
          null,
      );
    };
    const onUp = (m: PointerEvent) => {
      setCarry(null);
      setDropKey(null);
      if (!moved) return;
      dragged.current = Date.now();
      const over = under(m);
      const column = over?.closest<HTMLElement>("[data-calendar-column]");
      const day = keyDay(
        column?.dataset.calendarColumn ??
          over?.closest<HTMLElement>("[data-calendar-drop]")?.dataset.calendarDrop,
      );
      if (!day) return;
      const slot = column ? halfHourSlot(m.clientY - column.getBoundingClientRect().top, HOUR_H) : null;
      if (note.kind === "task") {
        if (!note.due_at) return;
        const clock = slot ?? minuteOfDay(note.due_at);
        const due_at = clockOn(day, clock);
        if (due_at === note.due_at) return;
        void update(note, due_at === null ? null : { due_at });
        return;
      }
      const event = noteEvent(note);
      if (!event) return;
      const patch =
        slot === null ? moveToDay(event, day) : timedOn(day, slot, event.minutes || undefined);
      if (
        patch &&
        patch.scheduled_at === note.scheduled_at &&
        patch.scheduled_minutes === note.scheduled_minutes
      )
        return;
      void update(note, patch);
    };
    trackPointer(ev.pointerId, onMove, onUp);
  };
  const noteMenu = useNoteMenu(openNote);
  const openMenu = (e: ReactMouseEvent, entry: DayEntry) => {
    const note = entry.noteId ? notes.find((n) => n.id === entry.noteId) : undefined;
    if (!note) return;
    e.preventDefault();
    e.stopPropagation();
    setMenu({ x: e.clientX, y: e.clientY, note });
  };
  const menuItems = (note: CorpusNote): ContextMenuItem[] => {
    const base = noteMenu(note);
    if (!noteEvent(note)) return base;
    const items = base.filter((item) => "separator" in item || item.key !== "make-task");
    items.splice(1, 0, {
      key: "unschedule",
      label: t("removeFromCalendar"),
      onSelect: () =>
        void update(note, {
          scheduled_at: null,
          scheduled_minutes: null,
        }),
    });
    return items;
  };
  const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(HTML_LANG[lang], opts);
  const dt = useDatetime();
  const timeFace = useMemo(
    () => ({ format: (d: Date) => formatTime(d, lang, dt.time) }),
    [lang, dt.time],
  );
  const spanName = useMemo(() => {
    if (level === "day") {
      return fmt({
        weekday: narrow ? "short" : "long",
        month: narrow ? "short" : "long",
        day: "numeric",
      }).format(anchor);
    }
    if (level === "week") {
      const a = startOfWeek(anchor);
      const b = new Date(a);
      b.setDate(a.getDate() + 6);
      const short = fmt({ month: "short", day: "numeric" });
      return `${short.format(a)} – ${short.format(b)}`;
    }
    if (level === "year") return String(anchor.getFullYear());
    return fmt({ month: "long", year: "numeric" }).format(anchor);
  }, [anchor, level, lang, narrow]);
  const step = (delta: number) => {
    const y = anchor.getFullYear();
    const m = anchor.getMonth();
    const d = anchor.getDate();
    if (level === "day") setAnchor(new Date(y, m, d + delta));
    else if (level === "week") setAnchor(new Date(y, m, d + delta * 7));
    else if (level === "year") setAnchor(new Date(y + delta, m, 1));
    else setAnchor(new Date(y, m + delta, 1));
  };
  const drillTo = (d: Date, next: Level) => {
    setAnchor(startOfDay(d));
    pickLevel(next);
  };
  const todayKey = dayKey(now);
  const weekdayNarrow = useMemo(() => {
    const f = fmt({ weekday: "narrow" });
    return Array.from({ length: 7 }, (_, i) => f.format(new Date(2026, 0, 5 + i)));
  }, [lang]);
  const weekdays = useMemo(() => {
    const f = fmt({ weekday: "short" });
    return Array.from({ length: 7 }, (_, i) => f.format(new Date(2026, 0, 5 + i)));
  }, [lang]);
  const entryRow = (entry: DayEntry, showTime: boolean, stack = false) => {
    const time = showTime && !entry.allDay ? timeFace.format(new Date(entry.at)) : null;
    const mark = entry.isEvent ? (
      <span className="mr-1 text-task">◆</span>
    ) : (
      <span className="mr-1 inline-flex align-[-1px] text-ink-2">
        <WorkTypeIcon goal={entry.isGoal} size={11} />
      </span>
    );
    const body =
      stack && time ? (
        <>
          <span className="block truncate text-3xs leading-3 text-ink-2">
            {entry.contBefore ? t("continued") : time}
            {entry.contAfter ? " →" : ""}
          </span>
          <span className="block truncate">
            {mark}
            <span className={entry.done ? "line-through" : ""}>{entry.label}</span>
          </span>
        </>
      ) : (
        <>
          {mark}
          {entry.contBefore && (
            <span aria-hidden className="mr-0.5 text-ink-2">
              ↳
            </span>
          )}
          {time && !entry.contBefore && <span className="mr-1 text-ink-2">{time}</span>}
          <span className={entry.done ? "line-through" : ""}>{entry.label}</span>
        </>
      );
    const local = entry.row?.source === "local" ? entry.row : null;
    return entry.noteId || local ? (
      <button
        key={entry.key}
        type="button"
        data-calendar-entry={entry.label}
        data-note-anchor={entry.noteId ?? undefined}
        onPointerDown={entry.noteId ? (ev) => beginCarry(ev, entry) : undefined}
        onContextMenu={(e) => openMenu(e, entry)}
        onClick={() => {
          if (Date.now() - dragged.current < 300) return;
          if (entry.noteId) setPreviewId(entry.noteId);
          else if (local) void adopt(local);
        }}
        className={`w-full shrink-0 rounded-corner-sm px-1 text-left text-2xs hover:bg-spot ${entry.done ? "text-ink-2" : "text-ink"} ${carry === entry.key ? "opacity-40" : ""} ${stack ? "" : "truncate"}`}
      >
        {body}
      </button>
    ) : (
      <span
        key={entry.key}
        data-calendar-entry={entry.label}
        title={entry.label}
        className={`block w-full shrink-0 px-1 text-2xs text-ink-2 ${stack ? "" : "truncate"}`}
      >
        {body}
      </span>
    );
  };
  const dayCell = (d: Date, dim: boolean, grain: "week" | "month") => {
    const k = dayKey(d);
    const list = entries.get(k) ?? [];
    if (narrow && grain === "month") {
      const chosen = k === dayKey(anchor);
      return (
        <button
          key={k}
          type="button"
          data-calendar-day={d.getDate()}
          data-calendar-cell
          data-calendar-pick={k}
          aria-pressed={chosen}
          onClick={() => setAnchor(startOfDay(d))}
          className={`flex h-12 flex-col items-center gap-1 rounded-none border-b border-r border-line pt-1.5 ${chosen ? "bg-spot" : "bg-surface"}`}
        >
          <span
            className={`inline-flex h-5 min-w-5 items-center justify-center rounded-corner-sm px-1 text-2xs ${
              k === todayKey
                ? "bg-ink font-medium text-bg"
                : dim
                  ? "text-line-strong"
                  : chosen
                    ? "font-medium text-ink"
                    : "text-ink-2"
            }`}
          >
            {d.getDate()}
          </span>
          <span aria-hidden className="flex h-1 items-center gap-0.5">
            {list.slice(0, 3).map((entry) => (
              <span
                key={entry.key}
                data-calendar-mark
                className={`h-1 w-1 rounded-full ${entry.done ? "bg-line-strong" : "bg-task"}`}
              />
            ))}
          </span>
        </button>
      );
    }
    const drafting = draftOn(d, true);
    const cap = Math.max(0, GRAIN[grain].cap - (drafting ? 1 : 0));
    const over = list.length - cap;
    return (
      <div
        key={k}
        data-calendar-day={d.getDate()}
        data-calendar-cell
        data-calendar-drop={k}
        onClick={(e) => {
          if (onGround(e.target)) startDraft(d, null);
        }}
        className={`group/day flex flex-col overflow-hidden border-b border-r border-line p-1.5 ${dropKey === k ? "bg-spot" : "bg-surface"} ${GRAIN[grain].cell}`}
      >
        <div className="flex shrink-0 items-center">
          <button
            type="button"
            data-calendar-drill={k}
            onClick={() => drillTo(d, "day")}
            className={`inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-corner-sm px-1 text-2xs ${
              k === todayKey
                ? "bg-ink font-medium text-bg"
                : dim
                  ? "text-line-strong hover:bg-spot hover:text-ink-2"
                  : "text-ink-2 hover:bg-spot hover:text-ink"
            }`}
          >
            {d.getDate()}
          </button>

          {!drafting && (
            <span aria-hidden className="ml-auto hidden pr-0.5 text-ink-2 group-hover/day:inline-flex">
              <PixelIcon name="write" size={10} />
            </span>
          )}
        </div>
        <div className="mt-0.5 flex min-h-0 flex-col gap-0.5">
          {drafting &&
            draftField(
              "w-full shrink-0 rounded-corner-sm border border-line-strong bg-bg px-1 text-2xs text-ink outline-none placeholder:text-ink-2",
            )}
          {list.slice(0, cap).map((entry) => entryRow(entry, grain === "week", grain === "week"))}
          {over > 0 && (
            <button
              type="button"
              data-calendar-more={over}
              onClick={() => drillTo(d, "day")}
              className="shrink-0 px-1 text-left text-3xs text-ink-2 hover:text-ink"
            >
              +{over}
            </button>
          )}
        </div>
      </div>
    );
  };
  const monthCells = useMemo(() => monthSweep(anchor.getFullYear(), anchor.getMonth()), [anchor]);
  const weekCells = useMemo(() => {
    const from = startOfWeek(anchor);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(from);
      d.setDate(from.getDate() + i);
      return d;
    });
  }, [anchor]);
  const dayList = entries.get(dayKey(anchor)) ?? [];
  const rowCell = level === "day" ? { "data-calendar-cell": "" } : {};
  const weekScrollRef = useRef<HTMLDivElement>(null);
  const weekHeadRef = useRef<HTMLDivElement>(null);
  const [headH, setHeadH] = useState(0);
  useEffect(() => {
    const el = weekHeadRef.current;
    if (!el) return;
    const read = () => setHeadH(Math.round(el.getBoundingClientRect().height));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [level]);
  const weekOpened = useRef({ key: "", until: 0, top: 0, left: 0 });
  const keepWeekPosition = () => {
    weekOpened.current.key = String(spanFrom);
    weekOpened.current.until = 0;
  };
  useEffect(() => {
    if (level !== "week") {
      weekOpened.current.key = "";
      return;
    }
    const el = weekScrollRef.current;
    if (!el) return;
    const key = `${spanFrom}`;
    const at = performance.now();
    const opening = weekOpened.current;
    if (opening.key !== key) {
      opening.key = key;
      opening.until = at + 1500;
    } else {
      if (at >= opening.until) return;
      if (el.scrollTop !== opening.top || el.scrollLeft !== opening.left) {
        opening.until = 0;
        return;
      }
    }
    let first = 8;
    for (const d of weekCells) {
      for (const e of entries.get(dayKey(d)) ?? []) {
        if (e.allDay || e.contBefore) continue;
        first = Math.min(first, new Date(e.at).getHours());
      }
    }
    el.scrollTop = Math.max(0, (first - 0.5) * HOUR_H);
    if (narrow) {
      const gutter = el.querySelector("[data-calendar-gutter]")?.getBoundingClientRect().width ?? 52;
      const keys = weekCells.map(dayKey);
      const at = Math.max(
        0,
        keys.includes(todayKey) ? keys.indexOf(todayKey) : keys.indexOf(dayKey(anchor)),
      );
      el.scrollLeft = (at * (el.scrollWidth - gutter)) / 7;
    }
    opening.top = el.scrollTop;
    opening.left = el.scrollLeft;
  }, [level, weekCells, entries, narrow]);
  const emptyMsg =
    level === "day"
      ? "emptyDay"
      : level === "week"
        ? "emptyWeek"
        : level === "year"
          ? "emptyYear"
          : "emptyMonth";
  const weekdayHead = (
    <div className="grid grid-cols-7 gap-px">
      {weekdays.map((w) => (
        <div key={w} className="px-1.5 pb-1 text-3xs font-medium uppercase tracking-wider text-ink-2">
          {w}
        </div>
      ))}
    </div>
  );
  return (
    <NoteDrawer
      note={preview}
      onClose={() => setPreviewId(null)}
      onOpenInEditor={openNote}
      hook="data-calendar-preview"
      mode="editor"
      widthKey="om-calendar-preview-w"
      contentFloor={560}
    >
      {() => (
        <>
          <TabPage
            title={t("calendar")}
            meta={
              <span
                data-calendar-month
                data-narrow={narrow || undefined}
                className="min-w-0 font-display text-sm font-medium text-ink"
              >
                {spanName}
              </span>
            }
            controls={
              <>
                <Button
                  size="small"
                  variant="secondary"
                  icon="write"
                  iconOnly={narrow}
                  aria-label={t("newEvent")}
                  title={narrow ? t("newEvent") : undefined}
                  data-calendar-new
                  onClick={newFromHeader}
                >
                  {narrow ? null : t("newEvent")}
                </Button>
                {!narrow && <span className="flex-1" />}
                <div
                  className={`flex flex-wrap items-center gap-2 ${narrow ? "w-full justify-between" : ""}`}
                >
                  <div className="flex gap-1 text-xs">
                    {(
                      [
                        { key: "day", msg: "levelDay" },
                        { key: "week", msg: "levelWeek" },
                        { key: "month", msg: "levelMonth" },
                        { key: "year", msg: "levelYear" },
                      ] as const
                    ).map((g) => (
                      <button
                        key={g.key}
                        type="button"
                        data-calendar-level={g.key}
                        aria-pressed={level === g.key}
                        onClick={() => pickLevel(g.key)}
                        className={`${BTN.pill(level === g.key)} px-2 py-1`}
                      >
                        {t(g.msg)}
                      </button>
                    ))}
                  </div>
                  <span aria-hidden className="h-4 w-px bg-line max-sm:hidden" />
                  <div className="flex shrink-0 items-center">
                    <button
                      type="button"
                      data-calendar-prev
                      aria-label={t("prevSpan")}
                      title={t("prevSpan")}
                      onClick={() => step(-1)}
                      className="inline-flex h-8 items-center px-1.5 text-ink-2 hover:bg-spot hover:text-ink"
                    >
                      <PixelIcon name="chevronLeft" size={14} />
                    </button>
                    <button
                      type="button"
                      data-calendar-today
                      onClick={() => {
                        weekOpened.current.key = "";
                        setAnchor(startOfDay(new Date()));
                      }}
                      className={`${BTN.pill(false)} px-2 py-1 text-xs`}
                    >
                      {t("today")}
                    </button>
                    <button
                      type="button"
                      data-calendar-next
                      aria-label={t("nextSpan")}
                      title={t("nextSpan")}
                      onClick={() => step(1)}
                      className="inline-flex h-8 items-center px-1.5 text-ink-2 hover:bg-spot hover:text-ink"
                    >
                      <PixelIcon name="chevronRight" size={14} />
                    </button>
                  </div>
                </div>
              </>
            }
          >
            {warning}
            {unsaved.map((item) => (
              <div
                key={item.id}
                role="alert"
                data-calendar-unsaved
                className="mb-2 flex flex-wrap items-center gap-2 rounded-corner border border-line-strong bg-surface p-2 text-xs text-ink"
              >
                <span className="min-w-0 flex-1 break-words">
                  <strong>{te("notSaved")}</strong> ·{" "}
                  {fmt({ month: "short", day: "numeric" }).format(item.schedule.scheduled_at!)}
                  {item.schedule.scheduled_minutes !== null &&
                    ` ${timeFace.format(new Date(item.schedule.scheduled_at!))}`}
                  <span className="block">{item.text}</span>
                  {item.memoryOnly && <span className="block">{te("recoveryUnavailable")}</span>}
                </span>
                <Button size="small" data-calendar-retry onClick={() => void saveDraft(item)}>
                  {te("retrySave")}
                </Button>
                <Button
                  size="small"
                  variant="quiet"
                  data-calendar-discard
                  onClick={() => discardCalendarDraft(item.id)}
                >
                  {t("discardEventDraft")}
                </Button>
              </div>
            ))}

            <div
              ref={bodyRef}
              data-calendar-body={narrow ? "narrow" : "wide"}
              className={
                level === "week" ? "flex min-h-0 flex-1 flex-col" : "min-h-0 flex-1 overflow-y-auto"
              }
            >
              <div className={level === "week" ? "flex min-h-0 flex-1 flex-col" : "pb-6"}>
                {level === "month" && (
                  <>
                    <div className="mt-3">{weekdayHead}</div>
                    <div data-calendar-grid className="grid grid-cols-7 border-l border-t border-line">
                      {monthCells.map((d) => dayCell(d, d.getMonth() !== anchor.getMonth(), "month"))}
                    </div>
                  </>
                )}

                {level === "week" && (
                  <div data-calendar-grid className="flex min-h-0 flex-1 flex-col overflow-hidden">
                    <div
                      ref={weekScrollRef}
                      onPointerDownCapture={keepWeekPosition}
                      onWheelCapture={keepWeekPosition}
                      onKeyDownCapture={keepWeekPosition}
                      onFocusCapture={keepWeekPosition}
                      className={`min-h-0 flex-1 ${narrow ? "overflow-auto" : "overflow-y-auto"}`}
                    >
                      <div
                        style={{
                          minWidth: narrow ? `calc(3.25rem + 7 * ${WEEK_COL_MIN})` : undefined,
                        }}
                      >
                        <div
                          ref={weekHeadRef}
                          className={`${SCROLL.stickyFade} top-0 z-20 grid bg-bg`}
                          style={{ gridTemplateColumns: WEEK_COLS }}
                        >
                          <div data-calendar-gutter className="sticky left-0 z-[1] bg-bg" />
                          {weekCells.map((d) => {
                            const isToday = dayKey(d) === todayKey;
                            return (
                              <button
                                key={`h-${dayKey(d)}`}
                                type="button"
                                data-calendar-drill={dayKey(d)}
                                onClick={() => drillTo(d, "day")}
                                className="flex flex-col items-center gap-0.5 pb-1.5 hover:bg-spot"
                              >
                                <span className="text-3xs font-medium uppercase tracking-wider text-ink-2">
                                  {fmt({ weekday: "short" }).format(d)}
                                </span>
                                <span
                                  className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-sm ${isToday ? "bg-ink font-medium text-bg" : "text-ink"}`}
                                >
                                  {d.getDate()}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        <div
                          className="sticky z-20 grid border-y border-line bg-bg"
                          style={{ gridTemplateColumns: WEEK_COLS, top: headH }}
                        >
                          <div className="sticky left-0 z-[1] bg-bg py-1 pr-2 text-right text-3xs uppercase tracking-wider text-ink-2">
                            {t("allDay")}
                          </div>
                          {weekCells.map((d) => (
                            <div
                              key={`a-${dayKey(d)}`}
                              data-calendar-band={dayKey(d)}
                              data-calendar-drop={dayKey(d)}
                              onClick={(e) => {
                                if (onGround(e.target)) startDraft(d, null);
                              }}
                              className={`min-h-7 border-l border-line p-0.5 ${dropKey === dayKey(d) ? "bg-spot" : ""}`}
                            >
                              {draftOn(d, true) &&
                                draftField(
                                  "block w-full rounded-corner-sm border border-line-strong bg-bg px-1 text-3xs text-ink outline-none placeholder:text-ink-2",
                                )}
                              {(entries.get(dayKey(d)) ?? [])
                                .filter((e) => e.allDay)
                                .map((e) => (
                                  <button
                                    key={e.key}
                                    type="button"
                                    data-calendar-entry={e.label}
                                    title={e.label}
                                    onPointerDown={e.noteId ? (ev) => beginCarry(ev, e) : undefined}
                                    onContextMenu={(ev) => openMenu(ev, e)}
                                    onClick={() => {
                                      if (Date.now() - dragged.current < 300) return;
                                      pickEntry(e, d);
                                    }}
                                    className={`block w-full truncate rounded-corner-sm px-1 text-left text-3xs ${carry === e.key ? "opacity-40" : ""} ${
                                      e.done
                                        ? "bg-bg text-ink-2 line-through"
                                        : "bg-spot text-ink hover:bg-line"
                                    }`}
                                  >
                                    {e.label}
                                  </button>
                                ))}
                            </div>
                          ))}
                        </div>
                        <div className="grid" style={{ gridTemplateColumns: WEEK_COLS }}>
                          <div className="sticky left-0 z-10 bg-bg">
                            {Array.from({ length: 24 }, (_, h) => (
                              <div
                                key={h}
                                style={{ height: HOUR_H }}
                                className="relative pr-2 text-right"
                              >
                                <span className="absolute right-2 -top-1.5 text-3xs text-ink-2">
                                  {h === 0 ? "" : formatHour(new Date(2026, 0, 1, h), lang, dt.time)}
                                </span>
                              </div>
                            ))}
                          </div>
                          {weekCells.map((d) => {
                            const dayList = (entries.get(dayKey(d)) ?? []).filter((e) => !e.allDay);
                            const timed = dayList.filter((e) => !e.due);
                            const dueLines = new Map<number, DayEntry[]>();
                            for (const e of dayList) {
                              if (!e.due) continue;
                              const at = new Date(e.at);
                              const min = at.getHours() * 60 + at.getMinutes();
                              const kin = dueLines.get(min) ?? [];
                              kin.push(e);
                              dueLines.set(min, kin);
                            }
                            const seats = seatBlocks(
                              timed.map((e) => ({
                                start: e.at,
                                end: e.at + e.minutes * 60000,
                              })),
                              WEEK_LANES,
                            );
                            return (
                              <div
                                key={`c-${dayKey(d)}`}
                                data-calendar-column={dayKey(d)}
                                onClick={(e) => {
                                  if (!onGround(e.target)) return;
                                  const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
                                  startDraft(d, halfHourSlot(y, HOUR_H));
                                }}
                                className={`relative select-none border-l border-line ${dropKey === dayKey(d) && carry ? "bg-spot" : ""}`}
                                style={{ height: 24 * HOUR_H }}
                              >
                                {Array.from({ length: 24 }, (_, h) => (
                                  <div
                                    key={h}
                                    data-calendar-cell
                                    style={{ height: HOUR_H }}
                                    className="border-b border-line"
                                  />
                                ))}
                                {timed.map((e, i) => {
                                  if (seats.hidden[i]) return null;
                                  const s = new Date(e.at);
                                  const top = (s.getHours() + s.getMinutes() / 60) * HOUR_H;
                                  const h = Math.max(18, (e.minutes / 60) * HOUR_H - 2);
                                  const w = 100 / (seats.breadth[i] ?? 1);
                                  return (
                                    <button
                                      key={e.key}
                                      type="button"
                                      data-calendar-entry={e.label}
                                      data-calendar-block={e.label}
                                      title={`${e.label} · ${timeFace.format(s)} – ${timeFace.format(new Date(e.at + e.minutes * 60000))}`}
                                      data-calendar-movable={e.event ? "" : undefined}
                                      onPointerDown={
                                        e.event ? (ev) => beginDrag(ev, e, "move") : undefined
                                      }
                                      onContextMenu={(ev) => openMenu(ev, e)}
                                      onClick={() => {
                                        if (Date.now() - dragged.current < 300) return;
                                        pickEntry(e, d);
                                      }}
                                      style={{
                                        top,
                                        height: h,
                                        left: `calc(${(seats.lane[i] ?? 0) * w}% + 2px)`,
                                        width: `calc(${w}% - 4px)`,
                                        ...(e.contBefore && {
                                          borderTopLeftRadius: 0,
                                          borderTopRightRadius: 0,
                                        }),
                                        ...(e.contAfter && {
                                          borderBottomLeftRadius: 0,
                                          borderBottomRightRadius: 0,
                                        }),
                                      }}
                                      className={`absolute flex flex-col overflow-hidden rounded-corner-sm border px-1 text-left text-3xs leading-tight hover:border-ink-2 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-ink ${h >= 30 ? "justify-start pt-1" : "justify-center"} ${e.contBefore ? "border-t-0" : ""} ${e.contAfter ? "border-b-0" : ""} ${
                                        e.done
                                          ? "border-line bg-bg text-ink-2 line-through"
                                          : "border-line-strong bg-spot text-ink"
                                      }`}
                                    >
                                      <span
                                        className={`w-full shrink-0 font-medium ${h >= 56 ? "line-clamp-2 break-words" : "block truncate"}`}
                                      >
                                        {e.contBefore && (
                                          <span aria-hidden className="mr-0.5 text-ink-2">
                                            ↳
                                          </span>
                                        )}
                                        {e.label}
                                      </span>

                                      {h >= 34 && (w === 100 || e.contBefore) && (
                                        <span className="block w-full truncate text-ink-2">
                                          {e.contBefore ? t("continued") : timeFace.format(s)}
                                          {e.contAfter ? " →" : ""}
                                        </span>
                                      )}

                                      {e.event && !e.contAfter && (
                                        <span
                                          aria-hidden
                                          data-calendar-resize
                                          title={t("resizeEvent")}
                                          onPointerDown={(ev) => beginDrag(ev, e, "resize")}
                                          className="absolute inset-x-0 bottom-0 h-1.5 cursor-ns-resize"
                                        />
                                      )}
                                    </button>
                                  );
                                })}
                                {draft && draft.minute !== null && draftOn(d, false) && (
                                  <div
                                    data-calendar-draft
                                    style={{
                                      top: (draft.minute / 60) * HOUR_H,
                                      height: (Math.min(60, 1440 - draft.minute) / 60) * HOUR_H - 2,
                                    }}
                                    className="absolute inset-x-0.5 z-10 rounded-corner-sm border border-line-strong bg-surface px-1"
                                  >
                                    {draftField(
                                      "h-full w-full bg-transparent text-2xs text-ink outline-none placeholder:text-ink-2",
                                    )}
                                  </div>
                                )}
                                {seats.folds.map((f) => {
                                  const fd = new Date(f.start);
                                  const top = (fd.getHours() + fd.getMinutes() / 60) * HOUR_H;
                                  return (
                                    <button
                                      key={`fold-${f.start}`}
                                      type="button"
                                      data-calendar-fold={f.count}
                                      onClick={() => drillTo(d, "day")}
                                      style={{ top: Math.max(0, top - 2) }}
                                      className="absolute right-0.5 z-[6] rounded-corner-sm bg-line px-1 text-3xs leading-4 text-ink hover:bg-line-strong"
                                    >
                                      +{f.count}
                                    </button>
                                  );
                                })}
                                {[...dueLines].map(([min, kin]) => (
                                  <div
                                    key={`due-${min}`}
                                    data-calendar-dueline={min}
                                    className="pointer-events-none absolute inset-x-0 z-[6]"
                                    style={{ top: (min / 60) * HOUR_H - 1 }}
                                  >
                                    <div
                                      className="h-0 border-t-2"
                                      style={{
                                        borderColor: kin.some((e) => !e.done)
                                          ? "var(--task)"
                                          : "var(--line)",
                                      }}
                                    />
                                    <div className="flex flex-col items-start gap-0.5 pl-0.5 pt-0.5">
                                      {kin.map((e) => (
                                        <button
                                          key={e.key}
                                          type="button"
                                          data-calendar-entry={e.label}
                                          data-calendar-due={e.label}
                                          onContextMenu={(ev) => openMenu(ev, e)}
                                          onClick={() => pickEntry(e, d)}
                                          className={`pointer-events-auto inline-flex max-w-full items-center truncate rounded-corner-sm border px-1 text-left text-3xs leading-4 ${
                                            e.done
                                              ? "border-line bg-bg text-ink-2 line-through"
                                              : "border-line bg-surface text-ink"
                                          }`}
                                        >
                                          <span className="mr-1 inline-flex text-ink-2">
                                            <WorkTypeIcon goal={e.isGoal} size={9} />
                                          </span>
                                          <span className="truncate">{e.label}</span>
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                ))}
                                {dayKey(d) === todayKey && (
                                  <span
                                    aria-hidden
                                    data-calendar-now
                                    style={{
                                      top: (now.getHours() + now.getMinutes() / 60) * HOUR_H,
                                    }}
                                    className="pointer-events-none absolute inset-x-0 h-px bg-flag"
                                  />
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {(level === "day" || (level === "month" && narrow)) && (
                  <div
                    {...(level === "day"
                      ? { "data-calendar-grid": "" }
                      : { "data-calendar-agenda": dayKey(anchor) })}
                    className="mt-3 flex flex-col"
                  >
                    {level === "month" && (
                      <h2 className="px-2 pb-1 text-xs font-medium text-ink-2">
                        {fmt({
                          weekday: "long",
                          month: "long",
                          day: "numeric",
                        }).format(anchor)}
                      </h2>
                    )}
                    {dayList.map((entry) => {
                      const time = !entry.allDay ? timeFace.format(new Date(entry.at)) : null;
                      const inner = (
                        <>
                          {entry.isEvent ? (
                            <span className="shrink-0 text-xs text-task">◆</span>
                          ) : (
                            <WorkIcon
                              noteId={entry.noteId}
                              goal={entry.isGoal}
                              status={entry.done ? "done" : "open"}
                            />
                          )}
                          <span
                            className={`min-w-0 flex-1 truncate text-sm ${entry.done ? "text-ink-2 line-through" : "text-ink"}`}
                          >
                            {entry.contBefore && (
                              <span aria-hidden className="mr-1 text-ink-2">
                                ↳
                              </span>
                            )}
                            {entry.label}
                          </span>
                          <span className="shrink-0 text-2xs tabular-nums text-ink-2">
                            {entry.contBefore ? t("continued") : (time ?? t("allDay"))}
                            {time && entry.isEvent && !entry.contAfter && (
                              <> – {timeFace.format(new Date(entry.at + entry.minutes * 60000))}</>
                            )}
                            {entry.contAfter ? " →" : ""}
                          </span>
                        </>
                      );
                      const cls = `flex w-full items-center gap-2 rounded-corner px-2 text-left ${GRAIN.day.cell}`;
                      return entry.noteId || entry.row?.source === "local" ? (
                        <button
                          key={entry.key}
                          type="button"
                          {...rowCell}
                          data-calendar-entry={entry.label}
                          onContextMenu={(e) => openMenu(e, entry)}
                          onClick={() => pickEntry(entry, anchor)}
                          className={`${cls} hover:bg-spot`}
                        >
                          {inner}
                        </button>
                      ) : (
                        <div
                          key={entry.key}
                          {...rowCell}
                          data-calendar-entry={entry.label}
                          className={cls}
                        >
                          {inner}
                        </div>
                      );
                    })}
                    {dayList.length === 0 && (
                      <div
                        {...rowCell}
                        className={`flex items-center px-2 text-sm text-ink-2 ${GRAIN.day.cell}`}
                      >
                        {t(dayKey(anchor) === todayKey ? "emptyDay" : "emptyThatDay")}
                      </div>
                    )}

                    {draftOn(anchor, true) ? (
                      <div className={`flex items-center gap-2 px-2 ${GRAIN.day.cell}`}>
                        <span className="shrink-0 text-xs text-task">◆</span>
                        {draftField(
                          "min-w-0 flex-1 rounded-corner-sm border border-line-strong bg-bg px-1.5 py-0.5 text-sm text-ink outline-none placeholder:text-ink-2",
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        data-calendar-new-row
                        onClick={() => startDraft(anchor, null)}
                        className={`flex w-full items-center gap-2 rounded-corner px-2 text-left text-sm text-ink-2 hover:bg-spot hover:text-ink ${GRAIN.day.cell}`}
                      >
                        <PixelIcon name="write" size={12} />
                        {t("newEvent")}
                      </button>
                    )}
                  </div>
                )}

                {level === "year" && (
                  <div
                    data-calendar-grid
                    className="mt-3 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
                  >
                    {Array.from({ length: 12 }, (_, m) => {
                      const first = new Date(anchor.getFullYear(), m, 1);
                      const isNow = m === now.getMonth() && anchor.getFullYear() === now.getFullYear();
                      return (
                        <div key={m} data-calendar-cell data-calendar-mini={m}>
                          <button
                            type="button"
                            data-calendar-drill={`${anchor.getFullYear()}-${m}`}
                            onClick={() => drillTo(first, "month")}
                            className={`mb-1 inline-flex items-center rounded-corner-sm px-1 font-display text-sm text-ink hover:bg-spot ${isNow ? "font-medium" : ""}`}
                          >
                            {fmt({ month: "long" }).format(first)}
                          </button>
                          <div className="grid grid-cols-7">
                            {weekdayNarrow.map((w, i) => (
                              <span
                                key={`${w}-${i}`}
                                className="pb-0.5 text-center text-3xs font-medium uppercase text-ink-2"
                              >
                                {w}
                              </span>
                            ))}
                            {monthSweep(anchor.getFullYear(), m).map((d) => {
                              const k = dayKey(d);
                              const out = d.getMonth() !== m;
                              const has = !out && (entries.get(k)?.length ?? 0) > 0;
                              return (
                                <button
                                  key={k}
                                  type="button"
                                  data-calendar-mini-day={out ? undefined : d.getDate()}
                                  onClick={() => drillTo(d, "day")}
                                  className="relative flex h-6 items-center justify-center rounded-corner-sm text-3xs hover:bg-spot"
                                >
                                  <span
                                    className={`inline-flex h-4 w-4 items-center justify-center rounded-full ${
                                      k === todayKey
                                        ? "bg-ink font-medium text-bg"
                                        : out
                                          ? "text-line-strong"
                                          : "text-ink"
                                    }`}
                                  >
                                    {d.getDate()}
                                  </span>
                                  {has && (
                                    <span
                                      aria-hidden
                                      data-calendar-mini-dot
                                      className="absolute bottom-0.5 h-1 w-1 rounded-full bg-task"
                                    />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {total === 0 && level !== "day" && !(level === "month" && narrow) && (
                  <p className="mt-4 text-sm text-ink-2">{t(emptyMsg)}</p>
                )}
              </div>
            </div>
          </TabPage>
          {menu && (
            <ContextMenu
              x={menu.x}
              y={menu.y}
              items={menuItems(menu.note)}
              onClose={() => setMenu(null)}
            />
          )}
        </>
      )}
    </NoteDrawer>
  );
}
export function CalendarView() {
  const t = useT(APPS);
  return (
    <AppGate id="calendar" title={t("calendar")}>
      <CalendarBody />
    </AppGate>
  );
}
