"use client";
import { useEffect, useState } from "react";
import { DatePicker } from "@/components/ui/DatePicker";
import {
  BELT_MENU_WIDTH,
  BeltField,
  BeltMenu,
  BeltMenuRow,
  BeltRow,
  BeltTrigger,
} from "@/components/ui/BeltControl";
import { Popout } from "@/components/ui/Popout";
import { readActiveApps } from "@/lib/apps";
import {
  EVENT_DEFAULT_MINUTES,
  EVENT_LENGTHS,
  allDayOn,
  formatLength,
  minuteOfDay,
  moveToDay,
  noonOf,
  noteEvent,
  timedOn,
  type SchedulePatch,
} from "@/lib/calendar";
import type { CorpusNote } from "@/lib/corpus";
import { formatDate, formatTime, useDatetime } from "@/lib/datetime";
import { EV } from "@/lib/events";
import { HTML_LANG, useLang, useT } from "@/lib/i18n";
import { useSchedule } from "@/components/useSchedule";
import { EDITOR } from "@/locales/editor";
type Seat = {
  left: number;
  right: number;
  bottom: number;
} | null;
function useCalendarOn(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const read = () => setOn(readActiveApps().includes("calendar"));
    read();
    window.addEventListener(EV.apps, read);
    return () => window.removeEventListener(EV.apps, read);
  }, []);
  return on;
}
export function EventStrip({ note }: { note: CorpusNote }) {
  const te = useT(EDITOR);
  const lang = useLang();
  const dt = useDatetime();
  const { update, warning } = useSchedule();
  const calendarOn = useCalendarOn();
  const [whenOpen, setWhenOpen] = useState(false);
  const [whenAt, setWhenAt] = useState<Seat>(null);
  const [lengthOpen, setLengthOpen] = useState(false);
  const [lengthAt, setLengthAt] = useState<Seat>(null);
  if (note.kind !== "note") return null;
  const event = noteEvent(note);
  if (!event && !calendarOn) return null;
  const write = (patch: SchedulePatch | null) => void update(note, patch);
  const day = event ? new Date(event.start) : null;
  const ends = event && !event.allDay ? event.start + event.minutes * 60000 : null;
  return (
    <BeltRow data-event-strip>
      <BeltField label={te("whenLabel")}>
        <BeltTrigger
          type="button"
          data-event-when={event ? (event.allDay ? "all-day" : "timed") : ""}
          open={whenOpen}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setWhenAt({ left: r.left, right: r.right, bottom: r.bottom });
            setWhenOpen((v) => !v);
          }}
        >
          <span className="whitespace-nowrap">
            {event
              ? `${formatDate(event.start, lang, dt.date)} ${
                  event.allDay
                    ? te("dpAllDay")
                    : `${formatTime(event.start, lang, dt.time)} – ${formatTime(ends!, lang, dt.time)}`
                }`
              : te("whenNone")}
          </span>
        </BeltTrigger>
        {whenOpen && whenAt && (
          <Popout anchor={whenAt} align="left" width="w-60" onClose={() => setWhenOpen(false)}>
            <DatePicker
              value={day ? noonOf(day) : null}
              lang={lang}
              todayLabel={te("dpToday")}
              clearLabel={te("dpClear")}
              onPick={(ts) => {
                setWhenOpen(false);
                if (ts === null) {
                  return write({ scheduled_at: null, scheduled_minutes: null });
                }
                const picked = new Date(ts);
                write(event ? moveToDay(event, picked) : allDayOn(picked));
              }}
              minutes={event && !event.allDay ? minuteOfDay(event.start) : null}
              onMinutes={(m) => {
                const on = day ?? new Date();
                write(
                  m === null
                    ? allDayOn(on)
                    : timedOn(on, m, event && !event.allDay ? event.minutes : EVENT_DEFAULT_MINUTES),
                );
              }}
              onTimeSubmit={() => setWhenOpen(false)}
              timeLabel={te("dateTime")}
              allDayLabel={te("dpAllDay")}
            />
          </Popout>
        )}
      </BeltField>
      {event && !event.allDay && (
        <>
          <BeltField label={te("lengthLabel")}>
            <BeltTrigger
              type="button"
              data-event-length={event.minutes}
              open={lengthOpen}
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setLengthAt({ left: r.left, right: r.right, bottom: r.bottom });
                setLengthOpen((v) => !v);
              }}
            >
              <span className="whitespace-nowrap">{formatLength(event.minutes, HTML_LANG[lang])}</span>
            </BeltTrigger>
            {lengthOpen && lengthAt && (
              <Popout
                anchor={lengthAt}
                align="left"
                width={BELT_MENU_WIDTH}
                onClose={() => setLengthOpen(false)}
              >
                <BeltMenu className="max-h-[calc(100vh-2rem)] overflow-y-auto">
                  {EVENT_LENGTHS.map((minutes) => (
                    <BeltMenuRow
                      key={minutes}
                      type="button"
                      data-event-length-option={minutes}
                      selected={event.minutes === minutes}
                      onClick={() => {
                        setLengthOpen(false);
                        write({
                          scheduled_at: event.start,
                          scheduled_minutes: minutes,
                        });
                      }}
                    >
                      {formatLength(minutes, HTML_LANG[lang])}
                    </BeltMenuRow>
                  ))}
                </BeltMenu>
              </Popout>
            )}
          </BeltField>
        </>
      )}
      {warning}
    </BeltRow>
  );
}
