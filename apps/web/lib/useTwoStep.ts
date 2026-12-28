"use client";
import { useCallback, useEffect, useRef, useState } from "react";
export function useTwoStep(onConfirm: () => void, ms = 4000) {
  const [armed, setArmed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const confirmRef = useRef(onConfirm);
  confirmRef.current = onConfirm;
  const disarm = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setArmed(false);
  }, []);
  const fire = useCallback(() => {
    if (!armed) {
      setArmed(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setArmed(false), ms);
      return;
    }
    disarm();
    confirmRef.current();
  }, [armed, ms, disarm]);
  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);
  return { armed, fire, disarm };
}
