import type { OpeningSearch } from "./agenda-openings";
import { clockMinute, clockSpan, durationIn } from "./agenda-interval";
export type CalendarDetail =
  | OpeningSearch
  | {
      kind: "conflicts" | "until" | "clarify";
    }
  | {
      kind: "at";
      minute: number;
      duration: number;
      fit?: number;
    }
  | {
      kind: "title";
      term: string;
    };
export type Weekday = {
  index: number;
  week: "this" | "next" | "nearest";
};
const weekdays = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const weekdayNames = weekdays.join("|");
export const weekdayToken = "(?:(?:this|next) )?(?:" + weekdayNames + ")";
export const weekdayPattern = new RegExp("\\b(?:(this|next) )?(" + weekdayNames + ")\\b", "u");
export function requestedWeekday(q: string): Weekday | undefined {
  const matched = weekdayPattern.exec(q);
  if (!matched) return;
  return {
    index: weekdays.indexOf(matched[2]!),
    week: matched[1] === "this" ? "this" : matched[1] === "next" ? "next" : "nearest",
  };
}
export function weekdayOffset(now: Date, day: Weekday) {
  const current = (now.getDay() + 6) % 7,
    target = (day.index + 6) % 7;
  const diff = target - current;
  return day.week === "this" ? diff : (diff + 7) % 7 || (day.week === "next" ? 7 : 0);
}
export function calendarDetail(q: string): CalendarDetail | undefined {
  if (
    /\b(?:overlaps?|double[ -]?book(?:ed|ing)?|conflicts?|clashes)\b/u.test(q) &&
    /\b(?:am i|today|tomorrow|meetings?|calendar|bookings?|events?|appointments?|schedule|this week|next week)\b/u.test(
      q,
    )
  )
    return { kind: "conflicts" };
  if (
    /\b(?:how (?:long|much time|many minutes) (?:do i have )?(?:until|before|till)|time until)\b.*\bnext (?:meeting|appointment|event|call)\b/u.test(
      q,
    )
  )
    return { kind: "until" };
  const withName =
    /^(?:(?:do (?:i|we) have|is there|when is|show(?: me)?|what time is|any) )(?:(?:a|an|any|my|the|our) )?(?:meetings?|calls?|appointments?|events?) (?:with|called|named|about) (.{1,60}?)(?: (?:(?:today|tomorrow|yesterday)(?: (?:morning|afternoon|evening))?|(?:this|next) (?:week|morning|afternoon|evening)))?$/u.exec(
      q,
    );
  if (
    withName &&
    !weekdayPattern.test(withName[1]!) &&
    !/\b(?:and|or|then|on|at|tomorrow|today|yesterday|with|in|from)\b/u.test(withName[1]!)
  ) {
    const term = withName[1]!.replace(/^["“']|["”']$/gu, "").trim();
    if (term) return { kind: "title", term };
  }
  const availability =
    /\b(?:(?:am i|are we|is my calendar) (?:free|open|available|busy|booked)|(?:can|could) (?:we|i) (?:fit|squeeze)|do (?:i|we) have (?:anything|time|room|a meeting)|(?:is there|any) (?:room|time|space) for|what(?:'s| is) (?:on|scheduled))\b/u;
  const span = clockSpan(q);
  const seeking =
    /\b(?:free|open|available|fit|slot|gap|window|squeeze|room for|time for)\b/u.test(q) ||
    /\b(?:find|show) (?:us |me )?(?:an? )?(?:\d|half)/u.test(q);
  if (!availability.test(q) && !(span !== undefined && seeking)) return;
  const amount = durationIn(q);
  if (span === null || amount === null) return { kind: "clarify" };
  if (span) {
    const { minute, duration } = span;
    if (/\b(?:minutes?|mins?|hours?|hrs?)\b/u.test(q) && !amount) return { kind: "clarify" };
    const fit = amount?.minutes;
    return { kind: "at", minute, duration, ...(fit && seeking ? { fit } : {}) };
  }
  if (/\b(?:from|between) (?:noon|midnight|\d)/u.test(q)) return { kind: "clarify" };
  const at = /\bat (noon|midnight|\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\b/u.exec(q)?.[1]?.trim();
  if (!at) return;
  const minute = clockMinute(at);
  if (minute === undefined) return { kind: "clarify" };
  const duration = amount?.minutes ?? 0;
  if (
    minute + duration > 1440 ||
    (amount && !duration) ||
    (/\b(?:fit|squeeze|room for|from|until|through|to \d)\b/u.test(q) && !duration)
  )
    return { kind: "clarify" };
  return { kind: "at", minute, duration };
}
export function requestedSlot(
  day: number,
  detail: Extract<
    CalendarDetail,
    {
      kind: "at";
    }
  >,
) {
  const date = new Date(day);
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, detail.minute);
  if (start.getHours() * 60 + start.getMinutes() !== detail.minute) return null;
  const repeated =
    new Date(start.getTime() + 3 * 3600000).getTimezoneOffset() - start.getTimezoneOffset();
  if (repeated > 0) {
    const later = new Date(start.getTime() + repeated * 60000);
    if (later.getHours() === start.getHours() && later.getMinutes() === start.getMinutes()) return null;
  }
  const end = start.getTime() + detail.duration * 60000;
  if (new Date(end).getTimezoneOffset() !== start.getTimezoneOffset()) return null;
  const later = new Date(start.getTime() + 3 * 3600000);
  const jump = later.getTimezoneOffset() - start.getTimezoneOffset();
  if (jump > 0) {
    const other = new Date(start.getTime() + jump * 60000);
    if (other.getHours() === start.getHours() && other.getMinutes() === start.getMinutes()) return null;
  }
  if (end > new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime()) return null;
  return { start: start.getTime(), end };
}
export function conflicting<
  T extends {
    at: number | null;
    end: number | null;
  },
>(events: T[], from: number, until: number) {
  const selected = new Set<T>();
  let longest: T | undefined;
  for (const e of events) {
    if (e.at === null || e.end === null || e.end <= from || e.at >= until) continue;
    if (longest && longest.end! > e.at) {
      selected.add(longest);
      selected.add(e);
    }
    if (!longest || e.end > longest.end!) longest = e;
  }
  return events.filter((e) => selected.has(e));
}
