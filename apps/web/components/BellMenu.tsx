"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useCompact } from "@/lib/compact";
import { MobileSheet } from "./ui/MobileSheet";
import { useRouter } from "@/lib/router";
import { PixelIcon } from "@/components/PixelIcon";
import { Popout } from "@/components/ui/Popout";
import { MENU } from "@/lib/ui";
import { BELL } from "@/locales/bell";
import { useT, useLang, HTML_LANG } from "@/lib/i18n";
import { useReminders } from "@/lib/reminders";
import { useCorpus } from "@/lib/store";
import { useDatetime, formatTime } from "@/lib/datetime";
import { agendaWords } from "@/locales/agenda";
import { LOCAL } from "@/locales/local";
import { EV } from "@/lib/events";
export function BellMenu() {
  const { active: compact, bellHost } = useCompact();
  const t = useT(BELL);
  const router = useRouter();
  const [openPanel, setOpenPanel] = useState(false);
  const [anchor, setAnchor] = useState<{
    left: number;
    right: number;
    bottom: number;
  } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const { open } = useCorpus();
  const { items, dot, dismiss, on } = useReminders();
  const lang = useLang(),
    l = useT(LOCAL),
    words = agendaWords[lang],
    dt = useDatetime();
  useEffect(() => {
    const reveal = () => {
      const rect = btnRef.current?.getBoundingClientRect();
      setAnchor(rect ?? { left: innerWidth - 76, right: innerWidth - 48, bottom: 32 });
      setOpenPanel(true);
    };
    window.addEventListener(EV.bell, reveal);
    return () => window.removeEventListener(EV.bell, reveal);
  }, []);
  useEffect(() => {
    setOpenPanel(false);
  }, [compact]);
  const previous = useRef<string | undefined>(undefined);
  const [announcement, say] = useState("");
  useEffect(() => {
    const current = items
      .filter((i) => i.urgent)
      .map((i) => i.key)
      .join("|");
    if (previous.current !== undefined && previous.current !== current)
      say(
        items
          .filter((i) => i.urgent)
          .map((i) => i.item.title)
          .join(" · "),
      );
    previous.current = current;
  }, [items]);
  const openNow = () => {
    const rect = btnRef.current?.getBoundingClientRect();
    if (rect) setAnchor({ left: rect.left, right: rect.right, bottom: rect.bottom });
    setOpenPanel(true);
  };
  const trigger = (
    <button
      ref={btnRef}
      type="button"
      data-bell-open
      aria-expanded={openPanel}
      aria-haspopup="dialog"
      data-bell-dot={dot ?? "none"}
      onClick={() => (openPanel ? setOpenPanel(false) : openNow())}
      aria-label={t("open")}
      title={t("open")}
      className="relative p-1 text-ink-2 hover:text-ink"
    >
      <PixelIcon name="bell" size={compact ? 18 : undefined} />
      {dot && (
        <span
          aria-hidden
          className={`absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full ${dot === "warn" ? "bg-flag" : "bg-task"}`}
        />
      )}
    </button>
  );
  const rows = (
    <>
      <div className={compact ? "px-1" : "max-h-[60vh] overflow-y-auto p-1"}>
        {on && items.length === 0 && <p className="px-2 py-3 text-xs text-ink-2">{t("empty")}</p>}
        {!on && (
          <button
            type="button"
            className="p-2 text-xs"
            onClick={() => {
              setOpenPanel(false);
              router.push("/settings/apps");
            }}
          >
            {l("remindersOff")}
          </button>
        )}
        {items.map(({ item, at, when, key }) => {
          const label = [
            words[when],
            new Date(at).toLocaleDateString(HTML_LANG[lang], { month: "short", day: "numeric" }),
            item.allDay ? null : formatTime(at, lang, dt.time),
          ]
            .filter(Boolean)
            .join(" · ");
          return (
            <div className="flex items-center gap-1" key={key} data-reminder={item.id}>
              <button
                className="flex min-w-0 flex-1 flex-col items-start gap-1 rounded-corner-sm p-2 text-left hover:bg-spot"
                type="button"
                onClick={() => {
                  setOpenPanel(false);
                  if (item.source === "event") router.push("/calendar");
                  else {
                    open(item.id);
                    router.push("/write");
                  }
                }}
              >
                <span className="max-w-full truncate text-sm">{item.title || words.untitled}</span>
                <span className={when === "overdue" ? "text-xs text-flag" : "text-xs text-ink-2"}>
                  {label}
                </span>
              </button>
              <button
                type="button"
                data-reminder-dismiss
                className="grid size-8 place-items-center rounded-corner-sm text-ink-2 hover:bg-spot"
                aria-label={t("dismiss") + " · " + item.title}
                onClick={() => dismiss(key)}
              >
                <PixelIcon name="close" size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
  const live = (
    <span role="status" className="sr-only">
      {announcement}
    </span>
  );
  if (compact)
    return (
      <>
        {bellHost &&
          createPortal(
            <>
              {trigger}
              {live}
            </>,
            bellHost,
          )}
        {openPanel && (
          <MobileSheet name="notifications" title={t("heading")} onClose={() => setOpenPanel(false)}>
            <div data-bell-panel>{rows}</div>
          </MobileSheet>
        )}
      </>
    );
  return (
    <>
      {trigger}
      {live}
      {openPanel && anchor && (
        <Popout
          anchor={anchor}
          width="w-80"
          onClose={() => setOpenPanel(false)}
          hook={{ "data-bell-panel": "" }}
        >
          <div className="px-3 py-2 text-xs font-medium text-ink">{t("heading")}</div>
          <div className={MENU.panelSeparator} />
          {rows}
        </Popout>
      )}
    </>
  );
}
