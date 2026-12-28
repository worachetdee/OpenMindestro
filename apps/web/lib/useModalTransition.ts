"use client";
import { useCallback, useEffect, useRef, useState } from "react";
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return reduced;
}
export function useModalTransition(
  onClosed: () => void,
  duration = 200,
): {
  active: boolean;
  requestClose: () => void;
} {
  const reduced = usePrefersReducedMotion();
  const [active, setActive] = useState(false);
  const closing = useRef(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closed = useRef(onClosed);
  closed.current = onClosed;
  useEffect(
    () => () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    },
    [],
  );
  useEffect(() => {
    if (reduced) {
      setActive(true);
      return;
    }
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        if (!closing.current) setActive(true);
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [reduced]);
  const requestClose = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    if (reduced) {
      closed.current();
      return;
    }
    setActive(false);
    closeTimer.current = setTimeout(() => closed.current(), duration);
  }, [reduced, duration]);
  return { active, requestClose };
}
