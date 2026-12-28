"use client";
import { useEffect, useLayoutEffect, useState } from "react";
const useClientLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
export function useClientEventValue<T>(
  fallback: T,
  read: () => T,
  event: string,
  beforePaint = false,
): T {
  const [value, setValue] = useState<T>(fallback);
  useClientLayoutEffect(() => {
    if (beforePaint) setValue(read());
  }, [beforePaint, read]);
  useEffect(() => {
    const sync = () => setValue(read());
    if (!beforePaint) sync();
    window.addEventListener(event, sync);
    return () => window.removeEventListener(event, sync);
  }, [beforePaint, event, read]);
  return value;
}
