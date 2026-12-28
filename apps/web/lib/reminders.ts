"use client";
import { viewSettings } from "@/lib/view-settings";

import { useEffect, useMemo, useState } from "react";
import { useDeadlineClock } from "./useDeadlineClock";
import { useCorpus } from "./store";
import { agendaData, type AgendaItem } from "./agenda-data";
import { isTaskLate } from "./task-deadline";

const KEY = "om-reminders";
const HIDDEN = "om-dismissed-reminders";
const SYNC = "om:reminder-changed";
function read() {
  return viewSettings.getItem(KEY) !== "off";
}
function dismissed() {
  try {
    const data: unknown = JSON.parse(viewSettings.getItem(HIDDEN) ?? "[]");
    return new Set<string>(
      Array.isArray(data) ? data.filter((key) => typeof key === "string").slice(-1000) : [],
    );
  } catch {
    return new Set<string>();
  }
}

export function useReminderSetting() {
  const [on, set] = useState(read);
  useEffect(() => {
    const update = () => set(read());
    window.addEventListener("storage", update);
    window.addEventListener(SYNC, update);
    return () => {
      window.removeEventListener("storage", update);
      window.removeEventListener(SYNC, update);
    };
  }, []);
  return [
    on,
    () => {
      viewSettings.setItem(KEY, on ? "off" : "on");
      window.dispatchEvent(new Event(SYNC));
    },
  ] as const;
}

export function useReminders() {
  const { version, reportReadError } = useCorpus();
  const [on] = useReminderSetting();
  const [ignored, setIgnored] = useState(dismissed);
  const [source, setSource] = useState<AgendaItem[]>([]);
  const now = useDeadlineClock();
  const d = new Date(now);
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const tomorrow = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
  useEffect(() => {
    if (!on) return;
    let current = true;
    void agendaData({ period: "twoDays", view: "overview", brief: true })
      .then((result) => {
        if (current) setSource(result.items);
      })
      .catch(reportReadError);
    return () => {
      current = false;
    };
  }, [on, version, day, reportReadError]);
  useEffect(() => {
    const sync = () => setIgnored(dismissed());
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  const items = useMemo(
    () =>
      on
        ? source
            .flatMap((item) => {
              const at = item.at;
              if (at === null) return [];
              const isTask = item.source === "task";
              if (!isTask && !item.allDay && item.end !== null && item.end <= now) return [];
              const late = isTask && isTaskLate(at, now);
              const soon = !item.allDay && at >= now && at <= now + 15 * 60000;
              const live = !isTask && !item.allDay && at <= now && item.end !== null && item.end > now;
              const when = late ? "overdue" : live ? "current" : at >= tomorrow ? "tomorrow" : "today";
              const key = [item.id, at, day, when, soon].join(":");
              if (ignored.has(key)) return [];
              return [{ item, when, at, urgent: late || soon || live, key } as const];
            })
            .sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.at - b.at)
        : [],
    [source, on, day, now, tomorrow, ignored],
  );
  const dismiss = (key: string) => {
    const all = dismissed();
    all.add(key);
    viewSettings.setItem(HIDDEN, JSON.stringify([...all].slice(-1000)));
    setIgnored(all);
  };
  return {
    on,
    items,
    dismiss,
    dot: items.some((i) => i.urgent) ? "warn" : items.some((i) => i.when === "today") ? "due" : null,
  };
}
