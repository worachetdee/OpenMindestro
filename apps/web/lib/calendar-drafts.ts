"use client";
import { useEffect, useState } from "react";
import type { SchedulePatch } from "./calendar";
import { insertCalendarNote } from "./corpus";
import { holdWork, releaseWork } from "./workguard";
const prefix = "om-calendar-draft-v1:";
type Draft = {
  id: string;
  text: string;
  schedule: SchedulePatch;
};
const drafts = new Map<string, Draft>();
const volatile = new Set<string>();
const saving = new Set<string>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());
function recover() {
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (!key.startsWith(prefix)) continue;
      const id = key.slice(prefix.length);
      if (drafts.has(id) || !/^[a-z0-9-]{1,64}$/i.test(id)) continue;
      try {
        const { text, schedule } = JSON.parse(sessionStorage.getItem(key) ?? "null");
        const { scheduled_at, scheduled_minutes } = schedule;
        if (
          typeof text !== "string" ||
          !text.trim() ||
          !Number.isSafeInteger(scheduled_at) ||
          !Number.isFinite(new Date(scheduled_at).getTime()) ||
          (scheduled_minutes !== null &&
            (!Number.isSafeInteger(scheduled_minutes) || scheduled_minutes <= 0))
        )
          continue;
        drafts.set(id, { id, text, schedule: { scheduled_at, scheduled_minutes } });
        holdWork(prefix + id);
      } catch {}
    }
  } catch {}
}
export function discardCalendarDraft(id: string) {
  if (saving.has(id)) return;
  drafts.delete(id);
  volatile.delete(id);
  try {
    sessionStorage.removeItem(prefix + id);
  } catch {}
  releaseWork(prefix + id);
  notify();
}
export async function saveCalendarDraft({ id, text, schedule }: Draft) {
  if (saving.has(id)) return false;
  saving.add(id);
  holdWork(prefix + id);
  drafts.set(id, { id, text, schedule });
  try {
    sessionStorage.setItem(prefix + id, JSON.stringify({ text, schedule }));
    volatile.delete(id);
  } catch {
    volatile.add(id);
  }
  notify();
  try {
    await insertCalendarNote(id, text.trim(), schedule);
  } catch {
    saving.delete(id);
    notify();
    return false;
  }
  saving.delete(id);
  discardCalendarDraft(id);
  return true;
}
export function useCalendarDrafts() {
  const [rows, setRows] = useState<
    (Draft & {
      memoryOnly: boolean;
    })[]
  >([]);
  useEffect(() => {
    const read = () =>
      setRows(
        [...drafts.values()]
          .filter((item) => !saving.has(item.id))
          .map((item) => ({ ...item, memoryOnly: volatile.has(item.id) })),
      );
    listeners.add(read);
    recover();
    read();
    return () => {
      listeners.delete(read);
    };
  }, []);
  return rows;
}
