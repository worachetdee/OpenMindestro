"use client";
import { viewSettings } from "@/lib/view-settings";

import { useCallback, useState } from "react";
function readStoredToggle(
  key: string,
  enabledValue: string,
  disabledValue: string,
  fallback: boolean,
): boolean {
  if (typeof window === "undefined") return fallback;
  const stored = viewSettings.getItem(key);
  if (stored === enabledValue) return true;
  if (stored === disabledValue) return false;
  return fallback;
}
export function useStoredToggle(
  key: string,
  enabledValue: string,
  disabledValue: string,
  fallback: boolean,
): readonly [boolean, () => void] {
  const [enabled, setEnabled] = useState(() =>
    readStoredToggle(key, enabledValue, disabledValue, fallback),
  );
  const toggle = useCallback(() => {
    setEnabled((current) => {
      const next = !current;
      viewSettings.setItem(key, next ? enabledValue : disabledValue);
      return next;
    });
  }, [disabledValue, enabledValue, key]);
  return [enabled, toggle] as const;
}
