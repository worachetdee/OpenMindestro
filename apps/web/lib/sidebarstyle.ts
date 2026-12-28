"use client";
import { viewSettings } from "@/lib/view-settings";

import { EV } from "@/lib/events";
import { useClientEventValue } from "@/lib/useClientEventValue";
export type SidebarStyle = "single" | "detailed";
const KEY = "om-sidebar-style";
export function readSidebarStyle(): SidebarStyle {
  return viewSettings.getItem(KEY) === "detailed" ? "detailed" : "single";
}
export function setSidebarStyle(style: SidebarStyle): void {
  if (style === "single") viewSettings.removeItem(KEY);
  else viewSettings.setItem(KEY, style);
  window.dispatchEvent(new Event(EV.sidebarStyle));
}
export function useSidebarStyle(): SidebarStyle {
  return useClientEventValue("single", readSidebarStyle, EV.sidebarStyle, true);
}
