"use client";
import { useCallback, useEffect, useState } from "react";
import { EV } from "../events";
import type { ScanProgress } from "./store";
import { EMPTY_PLAN, type ReviewPlan } from "./plan";
export type ReviewState = ScanProgress & {
  phase: "scanning" | "ready" | "paused" | "waiting" | "failed";
  plan: ReviewPlan;
};
const empty: ReviewState = { phase: "paused", plan: EMPTY_PLAN, scanned: 0, total: 0 };
type Battery = EventTarget & {
  charging: boolean;
  level: number;
};
export function useOrganization(enabled: boolean, noteVersions: string) {
  const [state, setState] = useState<ReviewState>(empty);
  const [revision, setRevision] = useState(0);
  const rescan = useCallback(() => {
    // Retire the old suggestions before another action can target a
    // revision that was just filed, undone, linked or dismissed.
    setState({ ...empty, phase: "scanning" });
    setRevision((v) => v + 1);
  }, []);
  useEffect(() => {
    if (!enabled) {
      setState(empty);
      return;
    }
    setState((previous) => ({ ...previous, phase: "scanning", scanned: 0 }));
    let timer: ReturnType<typeof setTimeout> | undefined;
    let active: AbortController | null = null;
    let battery: Battery | undefined;
    let disposed = false;
    const available = () =>
      document.visibilityState === "visible" && !(battery && !battery.charging && battery.level <= 0.2);
    const stop = () => {
      clearTimeout(timer);
      active?.abort();
      active = null;
    };
    const start = async () => {
      if (disposed || !available()) return;
      const controller = new AbortController();
      const signal = controller.signal;
      active = controller;
      let last = performance.now();
      const yieldWork = async () => {
        if (performance.now() - last < 6) return;
        await new Promise<void>((resolve) => {
          if (window.requestIdleCallback) window.requestIdleCallback(() => resolve(), { timeout: 250 });
          else setTimeout(resolve, 16);
        });
        last = performance.now();
      };
      try {
        const { scanWorkspace } = await import("./store");
        signal.throwIfAborted();
        const plan = await scanWorkspace({
          signal,
          yieldWork,
          onProgress: (progress) => {
            if (!signal.aborted)
              setState((previous) => ({ ...previous, phase: "scanning", ...progress }));
          },
        });
        if (!signal.aborted) setState((previous) => ({ ...previous, phase: "ready", plan }));
      } catch {
        if (!signal.aborted) setState((previous) => ({ ...previous, phase: "failed" }));
      } finally {
        if (active === controller) active = null;
      }
    };
    const schedule = (delay: number) => {
      if (disposed) return;
      stop();
      if (!available()) {
        setState((previous) => ({ ...previous, phase: "waiting" }));
        return;
      }
      timer = setTimeout(() => void start(), delay);
    };
    const wake = () => schedule(200);
    const change = () => schedule(850);
    let low = false;
    const power = () => {
      const next = !!battery && !battery.charging && battery.level <= 0.2;
      if (next === low) return;
      low = next;
      wake();
    };
    const events = [EV.dbChanged];
    events.forEach((event) => window.addEventListener(event, change));
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("pagehide", stop);
    window.addEventListener("pageshow", wake);
    const navigatorPower = navigator as Navigator & {
      getBattery?: () => Promise<Battery>;
    };
    if (navigatorPower.getBattery)
      void navigatorPower
        .getBattery()
        .then((status) => {
          if (disposed) return;
          battery = status;
          status.addEventListener("levelchange", power);
          status.addEventListener("chargingchange", power);
          power();
        })
        .catch(() => {});
    wake();
    return () => {
      disposed = true;
      stop();
      events.forEach((event) => window.removeEventListener(event, change));
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("pagehide", stop);
      window.removeEventListener("pageshow", wake);
      battery?.removeEventListener("levelchange", power);
      battery?.removeEventListener("chargingchange", power);
    };
  }, [enabled, revision, noteVersions]);
  return { state, rescan };
}
