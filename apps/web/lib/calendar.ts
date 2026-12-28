export const EVENT_DEFAULT_MINUTES = 60;
export const EVENT_SNAP = 15;
export const EVENT_LENGTHS = [15, 30, 45, 60, 90, 120, 180, 240, 480] as const;
export interface EventTime {
  start: number;
  minutes: number;
  allDay: boolean;
}
export interface SchedulePatch {
  scheduled_at: number | null;
  scheduled_minutes: number | null;
}
type Scheduled = {
  kind: string;
  scheduled_at: number | null;
  scheduled_minutes: number | null;
};
export function noteEvent(note: Scheduled): EventTime | null {
  if (note.kind !== "note" || note.scheduled_at === null || !Number.isFinite(note.scheduled_at))
    return null;
  const minutes = note.scheduled_minutes;
  if (minutes === null || !(minutes > 0)) {
    const clock = minuteOfDay(note.scheduled_at);
    return clock === 720 || clock === 0
      ? { start: note.scheduled_at, minutes: 0, allDay: true }
      : {
          start: note.scheduled_at,
          minutes: EVENT_DEFAULT_MINUTES,
          allDay: false,
        };
  }
  return { start: note.scheduled_at, minutes, allDay: false };
}
export const noonOf = (day: Date): number =>
  new Date(day.getFullYear(), day.getMonth(), day.getDate(), 12).getTime();
export function minuteOfDay(at: number): number {
  const d = new Date(at);
  return d.getHours() * 60 + d.getMinutes();
}
export const snapMinutes = (minutes: number, step: number = EVENT_SNAP): number =>
  Math.round(minutes / step) * step;
export function allDayOn(day: Date): SchedulePatch {
  return { scheduled_at: noonOf(day), scheduled_minutes: null };
}
export function clockOn(day: Date, minute: number): number | null {
  const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minute);
  return at.getFullYear() === day.getFullYear() &&
    at.getMonth() === day.getMonth() &&
    at.getDate() === day.getDate() &&
    minuteOfDay(at.getTime()) === minute
    ? at.getTime()
    : null;
}
export function timedOn(
  day: Date,
  minute: number,
  minutes: number = EVENT_DEFAULT_MINUTES,
): SchedulePatch | null {
  const at = clockOn(day, Math.min(Math.max(0, Math.round(minute)), 24 * 60 - 1));
  if (at === null) return null;
  return {
    scheduled_at: at,
    scheduled_minutes: Math.max(EVENT_SNAP, Math.round(minutes)),
  };
}
export function moveToDay(event: EventTime, day: Date): SchedulePatch | null {
  return event.allDay ? allDayOn(day) : timedOn(day, minuteOfDay(event.start), event.minutes);
}
export function shiftEvent(event: EventTime, days: number, minutes: number): SchedulePatch | null {
  const from = new Date(event.start);
  const day = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days);
  const at = Math.min(Math.max(0, minuteOfDay(event.start) + minutes), 24 * 60 - EVENT_SNAP);
  return timedOn(day, at, event.minutes);
}
export function eventTouches(event: EventTime, from: number, to: number): boolean {
  if (event.allDay) return event.start >= from && event.start < to;
  return event.start < to && event.start + event.minutes * 60000 > from;
}
export function halfHourSlot(y: number, hourHeight: number): number {
  return Math.max(0, Math.min(47, Math.floor((y / hourHeight) * 2))) * 30;
}
export function formatLength(minutes: number, locale: string): string {
  const unit = (value: number, name: "hour" | "minute") =>
    new Intl.NumberFormat(locale, {
      style: "unit",
      unit: name,
      unitDisplay: "short",
    }).format(value);
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes - hours * 60);
  if (hours === 0) return unit(rest, "minute");
  return rest === 0 ? unit(hours, "hour") : `${unit(hours, "hour")} ${unit(rest, "minute")}`;
}
