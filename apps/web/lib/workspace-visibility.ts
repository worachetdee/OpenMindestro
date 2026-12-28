"use client";
import { useLayoutEffect, useSyncExternalStore } from "react";
const locks = new WeakMap<
  HTMLElement,
  {
    count: number;
    previous: boolean;
  }
>();
const observers = new Set<() => void>();
let covers = 0;
export function useWorkspaceIsolation(active: boolean, opaque = false) {
  useLayoutEffect(() => {
    if (!active) return;
    const shell = document.querySelector<HTMLElement>("[data-app-shell]");
    if (!shell) return;
    const lock = locks.get(shell) ?? { count: 0, previous: shell.inert };
    locks.set(shell, lock);
    lock.count++;
    shell.inert = true;
    if (opaque && ++covers === 1) observers.forEach((notify) => notify());
    return () => {
      if (--lock.count === 0) {
        shell.inert = lock.previous;
        locks.delete(shell);
      }
      if (opaque && --covers === 0) observers.forEach((notify) => notify());
    };
  }, [active, opaque]);
}
export function workspaceCovered() {
  return covers > 0;
}
export function observeWorkspaceCover(notify: () => void) {
  observers.add(notify);
  return () => {
    observers.delete(notify);
  };
}
export function useWorkspaceCovered() {
  return useSyncExternalStore(observeWorkspaceCover, workspaceCovered, () => false);
}
