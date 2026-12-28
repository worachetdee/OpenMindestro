"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { TransitionEvent } from "react";
export const SHEET_MS = 240;
export function useSheetLife(onClosed: () => void) {
  const [shown, setShown] = useState(false);
  const leaving = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const done = useRef(onClosed);
  done.current = onClosed;
  useEffect(() => {
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => {
        if (!leaving.current) setShown(true);
      });
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
      window.clearTimeout(timer.current);
    };
  }, []);
  const finish = useCallback(() => {
    if (!leaving.current) return;
    leaving.current = false;
    window.clearTimeout(timer.current);
    done.current();
  }, []);
  const requestClose = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    setShown(false);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finish();
      return;
    }
    timer.current = window.setTimeout(finish, SHEET_MS + 60);
  }, [finish]);
  const onTransitionEnd = useCallback(
    (event: TransitionEvent) => {
      if (event.target !== event.currentTarget) return;
      if (event.propertyName !== "transform") return;
      finish();
    },
    [finish],
  );
  const reopen = useCallback(() => {
    leaving.current = false;
    window.clearTimeout(timer.current);
    setShown(true);
  }, []);
  return { shown, requestClose, reopen, onTransitionEnd };
}
