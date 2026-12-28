"use client";
import { usePathname } from "@/lib/router";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useCorpus } from "@/lib/store";
const useClientLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
export function useDraftFace(): {
  draftish: boolean;
  booted: boolean;
} {
  const { ready, activeId } = useCorpus();
  const [expectDraft, setExpectDraft] = useState(false);
  const [booted, setBooted] = useState(false);
  useClientLayoutEffect(() => {
    try {
      setExpectDraft(localStorage.getItem("om-active-note") === "@draft");
    } catch {}
    setBooted(true);
  }, []);
  return { draftish: ready ? !activeId : expectDraft, booted };
}
export function navActive(
  link: {
    key: string;
    href: string;
  },
  pathname: string,
  face: {
    draftish: boolean;
    booted: boolean;
  },
): {
  active: boolean;
  ambiguous: boolean;
} {
  const ambiguous = link.key === "write" && !face.booted && pathname === "/write";
  const active =
    link.key === "write"
      ? pathname === "/write" && !ambiguous && face.draftish
      : link.key === "notes"
        ? pathname === "/notes" || pathname === "/write"
        : link.key === "mind"
          ? pathname === "/mind" || pathname === "/chat"
          : pathname === link.href || (link.key === "tasks" && pathname === "/goals");
  return { active, ambiguous };
}
export function useSurfacePath(): string {
  const pathname = usePathname();
  const under = useRef("/write");
  if (/^\/(?:write|notes|mind|tasks|goals|calendar|chat)(?:\/|$)/.test(pathname))
    under.current = pathname === "/" || /^\/(write|notes)\//.test(pathname) ? "/write" : pathname;
  return under.current;
}
