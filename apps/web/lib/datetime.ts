"use client";
import { viewSettings } from "@/lib/view-settings";

import { EV } from "@/lib/events";
import { HTML_LANG, type Lang } from "@/lib/i18n";
import { useClientEventValue } from "@/lib/useClientEventValue";
export const DATE_FORMATS = ["auto", "dmy", "mdy", "ymd"] as const;
export type DateFormat = (typeof DATE_FORMATS)[number];
export const TIME_FORMATS = ["auto", "h12", "h24"] as const;
export type TimeFormat = (typeof TIME_FORMATS)[number];
const DATE_KEY = "om-date-format";
const TIME_KEY = "om-time-format";
export function readDateFormat(): DateFormat {
  if (typeof window === "undefined") return "auto";
  const v = viewSettings.getItem(DATE_KEY);
  return v && (DATE_FORMATS as readonly string[]).includes(v) ? (v as DateFormat) : "auto";
}
export function readTimeFormat(): TimeFormat {
  if (typeof window === "undefined") return "auto";
  const v = viewSettings.getItem(TIME_KEY);
  return v && (TIME_FORMATS as readonly string[]).includes(v) ? (v as TimeFormat) : "auto";
}
export function setDateFormat(next: DateFormat): void {
  viewSettings.setItem(DATE_KEY, next);
  window.dispatchEvent(new Event(EV.datetime));
}
export function setTimeFormat(next: TimeFormat): void {
  viewSettings.setItem(TIME_KEY, next);
  window.dispatchEvent(new Event(EV.datetime));
}
const DEFAULT_DATETIME: {
  date: DateFormat;
  time: TimeFormat;
} = {
  date: "auto",
  time: "auto",
};
function readDatetime(): {
  date: DateFormat;
  time: TimeFormat;
} {
  return { date: readDateFormat(), time: readTimeFormat() };
}
export function useDatetime(): {
  date: DateFormat;
  time: TimeFormat;
} {
  return useClientEventValue(DEFAULT_DATETIME, readDatetime, EV.datetime);
}
const pad = (n: number) => String(n).padStart(2, "0");
export function formatDate(
  at: number | Date,
  lang: Lang,
  fmt: DateFormat,
  opts: {
    year?: boolean;
  } = {},
): string {
  const d = at instanceof Date ? at : new Date(at);
  const year = opts.year !== false;
  if (fmt === "auto") {
    return new Intl.DateTimeFormat(
      HTML_LANG[lang],
      year ? { year: "numeric", month: "short", day: "numeric" } : { month: "short", day: "numeric" },
    ).format(d);
  }
  const dd = d.getDate();
  const mm = d.getMonth() + 1;
  const yy = d.getFullYear();
  switch (fmt) {
    case "dmy":
      return year ? `${dd}/${mm}/${yy}` : `${dd}/${mm}`;
    case "mdy":
      return year ? `${mm}/${dd}/${yy}` : `${mm}/${dd}`;
    default:
      return year ? `${yy}-${pad(mm)}-${pad(dd)}` : `${pad(mm)}-${pad(dd)}`;
  }
}
export function formatTime(at: number | Date, lang: Lang, fmt: TimeFormat): string {
  const d = at instanceof Date ? at : new Date(at);
  if (fmt === "h12") {
    return new Intl.DateTimeFormat(HTML_LANG[lang], {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(d);
  }
  if (fmt === "h24") {
    return new Intl.DateTimeFormat(HTML_LANG[lang], {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(d);
  }
  return new Intl.DateTimeFormat(HTML_LANG[lang], {
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
}
export function formatHour(at: number | Date, lang: Lang, fmt: TimeFormat): string {
  const d = at instanceof Date ? at : new Date(at);
  if (fmt === "h24") return `${pad(d.getHours())}:00`;
  return new Intl.DateTimeFormat(HTML_LANG[lang], {
    hour: "numeric",
    hour12: fmt === "h12" ? true : undefined,
  }).format(d);
}
export { dueClock } from "./task-deadline";
