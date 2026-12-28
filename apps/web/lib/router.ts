"use client";
import { useSyncExternalStore } from "react";
const signal = "om:navigate";
const subscribe = (update: () => void) => {
  window.addEventListener(signal, update);
  window.addEventListener("hashchange", update);
  window.addEventListener("popstate", update);
  return () => {
    window.removeEventListener("hashchange", update);
    window.removeEventListener(signal, update);
    window.removeEventListener("popstate", update);
  };
};
function go(path: string, replace = false) {
  const url = new URL(path, location.origin);
  if (url.origin !== location.origin) throw Error("Only local views can be opened here");
  if (location.pathname + location.search + location.hash === path) return;
  if (replace) history.replaceState(null, "", path);
  else history.pushState(null, "", path);
  window.dispatchEvent(new Event(signal));
}
const router = {
  push: (path: string) => go(path),
  replace: (path: string) => go(path, true),
  back: () => history.back(),
};
export function useRouter() {
  return router;
}
export function usePathname() {
  return useSyncExternalStore(
    subscribe,
    () => location.pathname,
    () => "/",
  );
}
export function useLocation() {
  return useSyncExternalStore(
    subscribe,
    () =>
      location.pathname + location.search + (location.pathname === "/settings" ? location.hash : ""),
    () => "/",
  );
}
