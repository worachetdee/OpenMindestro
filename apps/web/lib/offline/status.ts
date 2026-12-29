"use client";
import { useEffect, useState } from "react";
import { macVersion } from "@/lib/runtime";

// Access to the worker container itself can be restricted by the browser.
export function offlineWorker() {
  // The Mac app ships every asset and starts its own server. Always run
  // the installed version, even immediately after replacing the app.
  if (macVersion) return undefined;
  try {
    return navigator.serviceWorker;
  } catch {
    return undefined;
  }
}

// Read the active worker. A cache can already exist while a newer build is
// still installing, and its files may be incomplete until activation.
export function useOfflineStatus() {
  const [version, read] = useState("");
  const [waiting, wait] = useState(false);
  useEffect(() => {
    const workers = offlineWorker();
    if (!workers || !("caches" in window)) return;
    const controller = new AbortController();
    const options = { signal: controller.signal };
    let channel: MessageChannel | undefined;
    const check = (registration: ServiceWorkerRegistration) => {
      const worker = registration.active;
      if (options.signal.aborted || !worker) return;
      wait(!!registration.waiting);
      channel?.port1.close();
      const pair = new MessageChannel();
      channel = pair;
      pair.port1.onmessage = (event) => {
        const { name, version, total } = event.data ?? {};
        if (name !== "om-shell-v1-" + version || !/^[a-f0-9]{20}$/.test(version)) return;
        const verify = async () => {
          if (!(await caches.has(name))) return;
          const saved = await (await caches.open(name)).keys();
          if (!options.signal.aborted && channel === pair && saved.length === total) read(version);
        };
        void verify().catch(() => {});
        pair.port1.close();
      };
      worker.postMessage("om-shell-version", [pair.port2]);
    };
    void workers.ready
      .then((registration) => {
        if (options.signal.aborted) return;
        check(registration);
        const inspect = () =>
          registration.installing?.addEventListener("statechange", () => check(registration), options);
        inspect();
        registration.addEventListener("updatefound", inspect, options);
        workers.addEventListener("controllerchange", () => check(registration), options);
      })
      .catch(() => {});
    return () => {
      controller.abort();
      channel?.port1.close();
    };
  }, []);
  return { version, waiting };
}
