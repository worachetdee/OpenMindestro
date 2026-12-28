"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { formatTime, useDatetime } from "@/lib/datetime";
import { HTML_LANG, type Lang } from "@/lib/i18n";
import { BTN } from "@/lib/ui";
import { PixelIcon } from "@/components/PixelIcon";
import { readClockAny } from "@/lib/datechip";
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
export function DatePicker({
  value,
  lang,
  todayLabel,
  clearLabel,
  onPick,
  minutes,
  onMinutes,
  onTimeSubmit,
  timeLabel,
  allDayLabel,
}: {
  value: number | null;
  lang: Lang;
  todayLabel: string;
  clearLabel: string;
  onPick: (ts: number | null) => void;
  minutes?: number | null;
  onMinutes?: (m: number | null) => void;
  onTimeSubmit?: (m: number | null) => void;
  timeLabel?: string;
  allDayLabel?: string;
}) {
  const timeId = useId();
  const clockText = (m: number | null | undefined) =>
    m === null || m === undefined
      ? ""
      : `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  const [draft, setDraft] = useState(() => clockText(minutes));
  const sent = useRef<number | null | undefined>(minutes);
  useEffect(() => {
    if (sent.current === minutes) return;
    sent.current = minutes;
    setDraft(clockText(minutes));
  }, [minutes]);
  const send = (m: number | null) => {
    sent.current = m;
    onMinutes?.(m);
  };
  const dtPrefs = useDatetime();
  const [shelfOpen, setShelfOpen] = useState(false);
  const shelfRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!shelfOpen || !shelfRef.current) return;
    const idx = Math.round((minutes ?? 9 * 60) / 30);
    shelfRef.current.scrollTop = Math.max(0, idx * 24 - 36);
  }, [shelfOpen, minutes]);
  const pickShelf = (m: number) => {
    setDraft(clockText(m));
    send(m);
    setShelfOpen(false);
    onTimeSubmit?.(m);
  };
  const seed = value ? new Date(value) : new Date();
  const [year, setYear] = useState(seed.getFullYear());
  const [month, setMonth] = useState(seed.getMonth());
  const monthName = new Intl.DateTimeFormat(HTML_LANG[lang], {
    month: "long",
    year: "numeric",
  }).format(new Date(year, month, 1));
  const weekdays = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(HTML_LANG[lang], {
      weekday: "narrow",
    });
    return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(2026, 0, 5 + i)));
  }, [lang]);
  const cells = useMemo(() => {
    const lead = (new Date(year, month, 1).getDay() + 6) % 7;
    const start = new Date(year, month, 1 - lead);
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [year, month]);
  const step = (delta: number) => {
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  };
  const todayK = dayKey(new Date());
  const pickedK = value ? dayKey(new Date(value)) : null;
  const pickDay = (d: Date) =>
    onPick(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).getTime());
  return (
    <div data-date-picker className="w-60 p-2">
      <div className="flex items-center gap-1 pb-1.5">
        <span className="flex-1 px-1 text-xs font-medium text-ink">{monthName}</span>
        <button
          type="button"
          data-dp-prev
          aria-label={new Intl.DateTimeFormat(HTML_LANG[lang], {
            month: "long",
            year: "numeric",
          }).format(new Date(year, month - 1, 1))}
          onClick={() => step(-1)}
          className="inline-flex h-6 items-center px-1 text-ink-2 hover:bg-spot hover:text-ink"
        >
          <PixelIcon name="chevronLeft" size={12} />
        </button>
        <button
          type="button"
          data-dp-next
          aria-label={new Intl.DateTimeFormat(HTML_LANG[lang], {
            month: "long",
            year: "numeric",
          }).format(new Date(year, month + 1, 1))}
          onClick={() => step(1)}
          className="inline-flex h-6 items-center px-1 text-ink-2 hover:bg-spot hover:text-ink"
        >
          <PixelIcon name="chevronRight" size={12} />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 pb-0.5">
        {weekdays.map((w, i) => (
          <span
            key={`${w}-${i}`}
            className="text-center text-3xs font-medium uppercase tracking-wider text-ink-2"
          >
            {w}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {cells.map((d) => {
          const inMonth = d.getMonth() === month;
          const k = dayKey(d);
          const picked = k === pickedK;
          const today = k === todayK;
          return (
            <button
              key={k}
              type="button"
              data-dp-day={inMonth ? d.getDate() : undefined}
              aria-label={new Intl.DateTimeFormat(HTML_LANG[lang], { dateStyle: "full" }).format(d)}
              aria-pressed={picked}
              onClick={() => pickDay(d)}
              className={`h-7 rounded-corner-sm text-center text-2xs ${
                picked
                  ? "bg-ink font-medium text-bg"
                  : today
                    ? "bg-spot text-ink"
                    : inMonth
                      ? "text-ink hover:bg-spot"
                      : "text-ink-2 opacity-50 hover:bg-spot"
              }`}
            >
              {d.getDate()}
            </button>
          );
        })}
      </div>
      {onMinutes && (
        <div className="mt-1.5 flex items-center gap-2 border-t border-line pt-1.5">
          <label htmlFor={timeId} className="px-1 text-xs text-ink-2">
            {timeLabel ?? "time"}
          </label>
          <input
            data-dp-time
            id={timeId}
            value={draft}
            onFocus={() => setShelfOpen(true)}
            onChange={(event) => {
              const raw = event.target.value;
              setDraft(raw);
              if (!raw.trim()) return send(null);
              if (
                !/^\s*\d{1,2}:\d{2}\s*(am|pm)?\s*$/i.test(raw) &&
                !/^\s*\d{3,4}\s*(am|pm)?\s*$/i.test(raw)
              )
                return;
              const read = readClockAny(raw);
              if (read !== null) send(read);
            }}
            onBlur={() => {
              setShelfOpen(false);
              const read = readClockAny(draft);
              if (read === null && draft.trim()) return setDraft(clockText(minutes));
              setDraft(clockText(read));
              send(read);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape" && shelfOpen) {
                event.stopPropagation();
                setShelfOpen(false);
                return;
              }
              if (event.key !== "Enter") return;
              event.preventDefault();
              const read = readClockAny(draft);
              setDraft(clockText(read));
              send(read);
              setShelfOpen(false);
              onTimeSubmit?.(read);
            }}
            placeholder={allDayLabel ?? "--:--"}
            inputMode="numeric"
            maxLength={7}
            className="w-24 border border-line bg-bg px-1.5 py-0.5 text-center text-xs text-ink placeholder:text-ink-2"
          />
          <button
            type="button"
            data-dp-time-list
            aria-label={timeLabel ?? "time"}
            aria-expanded={shelfOpen}
            onMouseDown={(event) => {
              event.preventDefault();
              setShelfOpen((v) => !v);
            }}
            className={`${BTN.quiet} inline-flex items-center px-1 py-0.5`}
          >
            <PixelIcon name={shelfOpen ? "chevronUp" : "chevronDown"} size={12} />
          </button>
          {minutes !== null && minutes !== undefined && (
            <button
              type="button"
              data-dp-time-clear
              aria-label={allDayLabel ?? clearLabel}
              onClick={() => {
                setDraft("");
                send(null);
              }}
              className={`${BTN.quiet} px-1.5 py-0.5 text-xs`}
            >
              &times;
            </button>
          )}
        </div>
      )}
      {onMinutes && shelfOpen && (
        <div
          ref={shelfRef}
          data-dp-time-shelf
          className="mt-1 max-h-36 overflow-y-auto rounded-corner-sm border border-line bg-bg"
        >
          {Array.from({ length: 48 }, (_, i) => {
            const m = i * 30;
            return (
              <button
                key={m}
                type="button"
                data-dp-time-row={m}
                aria-pressed={minutes === m}
                onMouseDown={(event) => {
                  event.preventDefault();
                  pickShelf(m);
                }}
                className={`block h-6 w-full px-2 text-left text-xs leading-6 ${
                  minutes === m ? "bg-line text-ink" : "text-ink hover:bg-spot"
                }`}
              >
                {formatTime(new Date(2026, 0, 1, Math.floor(m / 60), m % 60), lang, dtPrefs.time)}
              </button>
            );
          })}
        </div>
      )}
      <div className="mt-1.5 flex items-center gap-1 border-t border-line pt-1.5">
        <button
          type="button"
          data-dp-today
          onClick={() => pickDay(new Date())}
          className={`${BTN.quiet} px-1.5 py-0.5 text-xs`}
        >
          {todayLabel}
        </button>
        <span className="flex-1" />
        <button
          type="button"
          data-dp-clear
          onClick={() => onPick(null)}
          className={`${BTN.quiet} px-1.5 py-0.5 text-xs`}
        >
          {clearLabel}
        </button>
      </div>
    </div>
  );
}
