"use client";
import { useEffect, useState } from "react";
import { getMeta, setMeta } from "@/lib/meta";
import { EV } from "@/lib/events";
const KEY = "pinned_notes";
const CAP = 20;
export async function pinnedNotes(): Promise<string[]> {
  try {
    const raw = await getMeta(KEY);
    const v: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}
export async function togglePinnedNote(id: string): Promise<boolean> {
  const cur = await pinnedNotes();
  const on = !cur.includes(id);
  const next = on ? [id, ...cur].slice(0, CAP) : cur.filter((x) => x !== id);
  await setMeta(KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(EV.notePins));
  return on;
}
export function usePinnedNotes(): string[] {
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    const read = () => void pinnedNotes().then(setIds);
    read();
    window.addEventListener(EV.notePins, read);
    window.addEventListener(EV.dbChanged, read);
    return () => {
      window.removeEventListener(EV.notePins, read);
      window.removeEventListener(EV.dbChanged, read);
    };
  }, []);
  return ids;
}
