"use client";
import { viewSettings } from "@/lib/view-settings";

import { useEffect, useState } from "react";
import { EV } from "./events";
export const APP_IDS = ["tasks", "calendar", "chat"] as const;
export type AppId = (typeof APP_IDS)[number];
export function readActiveApps(): AppId[] {
  try {
    const value = JSON.parse(viewSettings.getItem("om-apps") || "null");
    if (Array.isArray(value)) return APP_IDS.filter((id) => value.includes(id));
  } catch {}
  return [...APP_IDS];
}
export function setActiveApp(app: AppId, show: boolean) {
  const apps = new Set(readActiveApps());
  if (show) apps.add(app);
  else apps.delete(app);
  viewSettings.setItem("om-apps", JSON.stringify([...apps]));
  window.dispatchEvent(new Event(EV.apps));
}
export function useActiveApps() {
  const [apps, update] = useState<AppId[]>([...APP_IDS]);
  useEffect(() => {
    const changed = () => update(readActiveApps());
    changed();
    window.addEventListener(EV.apps, changed);
    window.addEventListener("storage", changed);
    return () => {
      window.removeEventListener(EV.apps, changed);
      window.removeEventListener("storage", changed);
    };
  }, []);
  return apps;
}

export const APP_REGISTRY = [
  { id: "tasks", name: "tasks", icon: "tasks", href: "/tasks" },
  { id: "calendar", name: "calendar", icon: "event", href: "/calendar" },
] as const;
export function useNavApps() {
  const enabled = useActiveApps();
  return APP_REGISTRY.filter((a) => enabled.includes(a.id));
}
