"use client";
import { useEffect, useState } from "react";
export type SortDir = "asc" | "desc";
export interface SortSpec {
  key: string;
  dir: SortDir;
}
export function useSortSpec(
  storageKey: string,
  fallback: SortSpec,
  natural: Record<string, SortDir>,
): {
  spec: SortSpec;
  pick: (key: string) => void;
  selectKey: (key: string) => void;
  setDirection: (dir: SortDir) => void;
} {
  const [spec, setSpec] = useState<SortSpec>(fallback);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as SortSpec;
      if (typeof parsed?.key === "string" && (parsed.dir === "asc" || parsed.dir === "desc")) {
        setSpec(parsed);
      }
    } catch {}
  }, [storageKey]);
  const pick = (key: string) => {
    setSpec((cur) => {
      const next: SortSpec =
        cur.key === key
          ? { key, dir: cur.dir === "asc" ? "desc" : "asc" }
          : { key, dir: natural[key] ?? "desc" };
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  };
  const selectKey = (key: string) => {
    setSpec((cur) => {
      if (cur.key === key) return cur;
      const next = { key, dir: natural[key] ?? "desc" } satisfies SortSpec;
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  };
  const setDirection = (dir: SortDir) => {
    setSpec((cur) => {
      if (cur.dir === dir) return cur;
      const next = { ...cur, dir };
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  };
  return { spec, pick, selectKey, setDirection };
}
export function cmpBy(
  a: number | string | null | undefined,
  b: number | string | null | undefined,
  dir: SortDir,
): number {
  const aNull = a === null || a === undefined || a === "";
  const bNull = b === null || b === undefined || b === "";
  if (aNull && bNull) return 0;
  if (aNull) return 1;
  if (bNull) return -1;
  const base =
    typeof a === "string" || typeof b === "string"
      ? String(a).localeCompare(String(b))
      : (a as number) - (b as number);
  return dir === "asc" ? base : -base;
}
