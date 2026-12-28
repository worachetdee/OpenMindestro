"use client";
import { useCallback, useEffect, useRef } from "react";
import { flushSync } from "react-dom";
export function useMindDrawerMorph(): (change: () => void, direction: "open" | "close") => void {
  const morphingRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const morph = useCallback((change: () => void, direction: "open" | "close") => {
    const doc = document as Document & {
      startViewTransition?: (update: () => void) => {
        finished: Promise<void>;
      };
    };
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!doc.startViewTransition || reduced || morphingRef.current) {
      flushSync(change);
      return;
    }
    morphingRef.current = true;
    const root = document.documentElement;
    root.setAttribute("data-mind-drawer-content-hidden", "");
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      root.setAttribute("data-mind-drawer-morph", "");
      root.setAttribute("data-mind-drawer-morph-direction", direction);
      let transition: {
        finished: Promise<void>;
      };
      try {
        transition = doc.startViewTransition!(() => flushSync(change));
      } catch {
        flushSync(change);
        root.removeAttribute("data-mind-drawer-morph");
        root.removeAttribute("data-mind-drawer-morph-direction");
        root.removeAttribute("data-mind-drawer-content-hidden");
        morphingRef.current = false;
        return;
      }
      void transition.finished
        .finally(() => {
          root.removeAttribute("data-mind-drawer-morph");
          root.removeAttribute("data-mind-drawer-morph-direction");
          requestAnimationFrame(() => {
            root.removeAttribute("data-mind-drawer-content-hidden");
            timerRef.current = setTimeout(() => {
              timerRef.current = null;
              morphingRef.current = false;
            }, 150);
          });
        })
        .catch(() => undefined);
    }, 110);
  }, []);
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      document.documentElement.removeAttribute("data-mind-drawer-morph");
      document.documentElement.removeAttribute("data-mind-drawer-morph-direction");
      document.documentElement.removeAttribute("data-mind-drawer-content-hidden");
    };
  }, []);
  return morph;
}
