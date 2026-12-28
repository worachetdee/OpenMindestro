"use client";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { usePathname } from "@/lib/router";
import { useDuoPosture, watchDuo } from "./duo";
const compactQuery = "(max-width: 767px), (pointer: coarse) and (max-height: 480px)";
const subscribe = (callback: () => void) => {
  const media = matchMedia(compactQuery);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
};
const matches = () => matchMedia(compactQuery).matches;
type Compact = {
  active: boolean;
  activityHost: HTMLElement | null;
  placeActivity: (host: HTMLElement | null) => void;
  bellHost: HTMLElement | null;
  placeBell: (host: HTMLElement | null) => void;
  project: {
    current: string | null;
  };
};
const Shell = createContext<Compact>({
  active: false,
  activityHost: null,
  placeActivity: () => {},
  project: { current: null },
  bellHost: null,
  placeBell: () => {},
});
export function CompactProvider({ children }: { children: ReactNode }) {
  const phone = useSyncExternalStore(subscribe, matches, () => false);
  const duo = useDuoPosture();
  const path = usePathname();
  const active = phone || !!duo;
  const project = useRef<string | null>(null);
  const [activityHost, placeActivity] = useState<HTMLElement | null>(null);
  const [bellHost, placeBell] = useState<HTMLElement | null>(null);
  useEffect(() => watchDuo(), []);
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (active) root.dataset.compactUi = duo ? "duo" : "phone";
    if (duo) root.dataset.duoRoute = path.split("/")[1] || "write";
    return () => {
      delete root.dataset.compactUi;
      if (duo) delete root.dataset.duoRoute;
    };
  }, [active, path, duo]);
  const value = useMemo(
    () => ({ active, activityHost, placeActivity, bellHost, placeBell, project }),
    [active, activityHost, bellHost],
  );
  return <Shell.Provider value={value}>{children}</Shell.Provider>;
}
export const useCompact = () => useContext(Shell);
export function useCreationProject(folder: string | null, primary = true) {
  const { project, active } = useCompact();
  useLayoutEffect(() => {
    if (!active || !primary) return;
    project.current = folder;
    return () => {
      project.current = null;
    };
  }, [project, folder, active, primary]);
}
