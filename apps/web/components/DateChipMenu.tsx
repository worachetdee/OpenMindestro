"use client";
import { useEffect, useState } from "react";
import { Popout } from "@/components/ui/Popout";
import type { Editor } from "@tiptap/react";
import { DatePicker } from "@/components/ui/DatePicker";
import { isoOf, type DateAsk } from "@/lib/datechip";
import { EV } from "@/lib/events";
import { useLang, useT } from "@/lib/i18n";
import { EDITOR } from "@/locales/editor";
export function DateChipMenu({ editor }: { editor: Editor | null }) {
  const te = useT(EDITOR);
  const lang = useLang();
  const [ask, setAsk] = useState<DateAsk | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  useEffect(() => {
    const open = (event: Event) => {
      const detail = (event as CustomEvent<DateAsk>).detail;
      setAsk(detail);
      setMinutes(detail.minutes);
    };
    window.addEventListener(EV.dateChip, open);
    return () => window.removeEventListener(EV.dateChip, open);
  }, []);
  if (!ask || !editor || typeof document === "undefined") return null;
  const write = (ts: number | null, mins: number | null) => {
    if (ts === null) {
      setAsk(null);
      return;
    }
    if (!ask) return;
    const text = isoOf(ts, mins);
    editor.chain().focus().insertContentAt({ from: ask.docFrom, to: ask.docTo }, text).run();
    setAsk(null);
  };
  const close = () => {
    if (ask?.iso && minutes !== ask.minutes) write(ask.ts, minutes);
    else setAsk(null);
  };
  return (
    <Popout
      anchor={{ left: ask.x - 120, right: ask.x + 120, bottom: ask.y + 6 }}
      align="left"
      width="w-max"
      onClose={close}
      onEscape={() => setAsk(null)}
      hook={{ "data-datechip-menu": "", role: "dialog", "aria-label": te("dateChip") }}
    >
      {!ask.iso && (
        <p
          data-datechip-offer
          className="border-b border-line px-3 py-2 text-xs leading-relaxed text-ink-2"
        >
          {te("dateOffer")}
        </p>
      )}
      <DatePicker
        value={ask.ts}
        lang={lang}
        todayLabel={te("dateToday")}
        clearLabel={ask.iso ? te("dateCancel") : te("dateNotDate")}
        timeLabel={te("dateTime")}
        allDayLabel={te("dpAllDay")}
        minutes={minutes}
        onMinutes={setMinutes}
        onTimeSubmit={(mins) => write(ask.ts, mins)}
        onPick={(ts) => write(ts, minutes)}
      />
    </Popout>
  );
}
