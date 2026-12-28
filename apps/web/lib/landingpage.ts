"use client";
import { viewSettings } from "@/lib/view-settings";

import { APP_REGISTRY, readActiveApps } from "@/lib/apps";
export const LANDING_KEY = "om-landing";
export const CORE_LANDINGS = ["write", "notes", "mind", "chat"] as const;
export const DEFAULT_LANDING: string = "write";
export function landingHref(id: string): string {
  return id === DEFAULT_LANDING ? "/write" : `/${id}`;
}
function standing(id: string, active: string[]): boolean {
  if (id === "chat") return active.includes("chat");
  if ((CORE_LANDINGS as readonly string[]).includes(id)) return true;
  return APP_REGISTRY.some((a) => a.id === id) && active.includes(id);
}
export function readLandingPref(): string {
  if (typeof window === "undefined") return DEFAULT_LANDING;
  const raw = viewSettings.getItem(LANDING_KEY);
  if (!raw || raw === DEFAULT_LANDING) return DEFAULT_LANDING;
  if (standing(raw, readActiveApps())) return raw;
  viewSettings.removeItem(LANDING_KEY);
  return DEFAULT_LANDING;
}
export function writeLandingPref(id: string): void {
  if (id === DEFAULT_LANDING) viewSettings.removeItem(LANDING_KEY);
  else viewSettings.setItem(LANDING_KEY, id);
}
export function landingChoices(activeAppIds: string[]): string[] {
  return [
    ...CORE_LANDINGS.filter((id) => id !== "chat" || activeAppIds.includes(id)),
    ...APP_REGISTRY.filter((a) => activeAppIds.includes(a.id)).map((a) => a.id),
  ];
}
