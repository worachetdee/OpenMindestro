"use client";
import { viewSettings } from "@/lib/view-settings";

import { useCompact } from "@/lib/compact";
import { HIGHLIGHT } from "@/lib/ui";
import { Link } from "./Link";
import { useRouter } from "@/lib/router";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { APP_REGISTRY, useNavApps, useActiveApps } from "@/lib/apps";
import { CorpusPane } from "@/components/CorpusPane";
import { PixelIcon } from "@/components/PixelIcon";
import { NavRowNewMenu, type NavRowActionAnchor } from "@/components/NavRowNewMenu";
import { LocalProfile } from "./LocalProfile";
import { LINKS } from "./Link";
import { useT } from "@/lib/i18n";
import { CHROME, NAV } from "@/locales/chrome";
import { APPS } from "@/locales/apps";
import { navActive, useDraftFace, useSurfacePath } from "@/lib/navface";
import { useCorpus } from "@/lib/store";
import { useIsDesktop } from "@/lib/useIsDesktop";
import { EV } from "@/lib/events";
type DrawerMode = "open" | "compact" | "hidden";
const SIDEBAR_TAB_ORDER_KEY = "om-sidebar-tab-order";
const SIDEBAR_TAB_ORDER_EVENT = "om:sidebar-tab-order";
const SIDEBAR_TAB_KEYS: string[] = [
  ...LINKS.map((link) => link.key),
  ...APP_REGISTRY.map((app) => app.id),
];
function normalizeSidebarTabOrder(value: unknown): string[] {
  const saved = Array.isArray(value)
    ? value.filter((key): key is string => typeof key === "string" && SIDEBAR_TAB_KEYS.includes(key))
    : [];
  return [...new Set([...saved, ...SIDEBAR_TAB_KEYS])];
}
function readSidebarTabOrder(): string[] {
  try {
    return normalizeSidebarTabOrder(JSON.parse(viewSettings.getItem(SIDEBAR_TAB_ORDER_KEY) ?? "[]"));
  } catch {
    return [...SIDEBAR_TAB_KEYS];
  }
}
function mergeVisibleTabOrder(
  fullOrder: string[],
  visibleKeys: string[],
  nextVisibleOrder: string[],
): string[] {
  const visible = new Set(visibleKeys);
  let index = 0;
  return fullOrder.map((key) => (visible.has(key) ? (nextVisibleOrder[index++] ?? key) : key));
}
const COMPACT_W = 50;
const COMPACT_H_FALLBACK = 258;
export function SideDrawer() {
  const { active } = useCompact();
  return active ? null : <DesktopDrawer />;
}
function DesktopDrawer() {
  const router = useRouter();
  const isDesktop = useIsDesktop();
  const t = useT(NAV);
  const tc = useT(CHROME);
  const ta = useT(APPS);
  const apps = useNavApps();
  const navRowCount = LINKS.length + apps.length;
  const pathname = useSurfacePath();
  const { ready } = useCorpus();
  const draftFace = useDraftFace();
  const [mode, setModeState] = useState<DrawerMode>("open");
  const [mindUiHidden, setMindUiHidden] = useState(false);
  const mindUiHiddenRef = useRef(false);
  mindUiHiddenRef.current = mindUiHidden;
  const [compactH, setCompactH] = useState(COMPACT_H_FALLBACK);
  const [newAnchor, setNewAnchor] = useState<NavRowActionAnchor | null>(null);
  const [tabOrder, setTabOrder] = useState<string[]>(SIDEBAR_TAB_KEYS);
  const tabOrderRef = useRef(tabOrder);
  const [draggedTab, setDraggedTab] = useState<string | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const suppressTabClickRef = useRef(false);
  const navRef = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const profile = nav.parentElement?.querySelector<HTMLElement>("[data-sidebar-profile]");
    const measure = () => {
      const next = Math.round(nav.offsetTop + nav.scrollHeight + 10);
      if (next <= 40) return;
      setCompactH(next);
      try {
        viewSettings.setItem("om-boot-metrics", JSON.stringify({ nh: next, nht: 8 + next / 2 }));
      } catch {}
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    if (profile) observer.observe(profile);
    return () => observer.disconnect();
  }, [navRowCount]);
  const modeRef = useRef<DrawerMode>("open");
  const prevMode = useRef<Exclude<DrawerMode, "hidden">>("open");
  const [width, setWidth] = useState(320);
  const widthRef = useRef(320);
  const [squeezeMax, setSqueezeMax] = useState(Number.POSITIVE_INFINITY);
  useEffect(() => {
    const onSqueeze = (event: Event) => {
      const detail = (event as CustomEvent<number>).detail;
      setSqueezeMax(typeof detail === "number" ? detail : Number.POSITIVE_INFINITY);
    };
    window.addEventListener(EV.squeeze, onSqueeze);
    return () => window.removeEventListener(EV.squeeze, onSqueeze);
  }, []);
  useEffect(() => {
    const onMindUi = (event: Event) => {
      setMindUiHidden(Boolean((event as CustomEvent<boolean>).detail));
    };
    window.addEventListener(EV.mindUi, onMindUi);
    return () => window.removeEventListener(EV.mindUi, onMindUi);
  }, []);
  const [resizing, setResizing] = useState(false);
  const [booted, setBooted] = useState(false);
  const apply = (next: DrawerMode) => {
    if (modeRef.current !== "hidden") {
      prevMode.current = modeRef.current as Exclude<DrawerMode, "hidden">;
    }
    modeRef.current = next;
    viewSettings.setItem("om-drawer", next);
    viewSettings.setItem("om-drawer-prev", prevMode.current);
    setModeState(next);
  };
  const toggleCompact = () => {
    apply(modeRef.current === "compact" ? "open" : "compact");
  };
  const toggleHidden = () => apply(modeRef.current === "hidden" ? prevMode.current : "hidden");
  const chatOn = useActiveApps().includes("chat");
  const useClientLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
  useClientLayoutEffect(() => {
    const restoredTabOrder = readSidebarTabOrder();
    tabOrderRef.current = restoredTabOrder;
    setTabOrder(restoredTabOrder);
    const saved = viewSettings.getItem("om-drawer");
    const savedPrev = viewSettings.getItem("om-drawer-prev");
    if (savedPrev === "open" || savedPrev === "compact") {
      prevMode.current = savedPrev;
    }
    if (saved === "open" || saved === "compact" || saved === "hidden") {
      modeRef.current = saved;
      if (saved !== "hidden") prevMode.current = saved;
      setModeState(saved);
    } else if (viewSettings.getItem("om-show-notes") === "off") {
      modeRef.current = "hidden";
      setModeState("hidden");
    } else {
      modeRef.current = "compact";
      setModeState("compact");
      viewSettings.setItem("om-drawer", "compact");
    }
    const savedW = Number(viewSettings.getItem("om-notes-width"));
    if (savedW >= 260) {
      widthRef.current = savedW;
      setWidth(savedW);
    }
    setBooted(true);
  }, []);
  useEffect(() => {
    const syncTabOrder = () => {
      const next = readSidebarTabOrder();
      tabOrderRef.current = next;
      setTabOrder(next);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === SIDEBAR_TAB_ORDER_KEY) syncTabOrder();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(SIDEBAR_TAB_ORDER_EVENT, syncTabOrder);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(SIDEBAR_TAB_ORDER_EVENT, syncTabOrder);
    };
  }, []);
  useEffect(
    () => () => {
      dragCleanupRef.current?.();
    },
    [],
  );
  useEffect(() => {
    const onToggle = (event: Event) => {
      if ((event as CustomEvent).detail !== "notes") return;
      event.preventDefault();
      if (mindUiHiddenRef.current) {
        window.dispatchEvent(new Event(EV.mindUiRestore));
        setMindUiHidden(false);
        if (modeRef.current !== "hidden") return;
      }
      toggleHidden();
    };
    window.addEventListener(EV.togglePane, onToggle);
    return () => {
      window.removeEventListener(EV.togglePane, onToggle);
    };
  }, []);
  const displayMode: DrawerMode = mindUiHidden ? "hidden" : mode;
  const shownW =
    mode === "open" && Number.isFinite(squeezeMax)
      ? Math.max(220, Math.min(width, squeezeMax - 12))
      : width;
  useEffect(() => {
    if (!booted) return;
    const w = displayMode === "hidden" ? 0 : (displayMode === "compact" ? COMPACT_W : shownW) + 12;
    document.documentElement.style.setProperty("--drawer-w", `${w}px`);
    window.dispatchEvent(new Event(EV.layout));
  }, [displayMode, shownW, booted]);
  const startResize = (event: React.PointerEvent) => {
    if (modeRef.current !== "open") return;
    event.preventDefault();
    setResizing(true);
    const onMove = (e: PointerEvent) => {
      const max = Math.min(520, window.innerWidth - 460);
      const next = Math.min(Math.max(e.clientX, 220), Math.max(240, max));
      widthRef.current = next;
      setWidth(next);
    };
    const detach = () => {
      setResizing(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
    };
    const onUp = () => {
      detach();
      viewSettings.setItem("om-notes-width", String(Math.round(widthRef.current)));
    };
    const onCancel = () => detach();
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  };
  const [motionReady, setMotionReady] = useState(false);
  useEffect(() => {
    if (!ready) return;
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setMotionReady(true));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, [ready]);
  const motion =
    resizing || !motionReady
      ? ""
      : "md:motion-safe:transition-[width,height,margin-left,opacity] md:motion-safe:duration-300 md:ease-out";
  const face = displayMode === "hidden" ? (mode === "hidden" ? prevMode.current : mode) : displayMode;
  const faceW = face === "compact" ? COMPACT_W : shownW;
  const visibleTabKeys: string[] = [...LINKS.map((link) => link.key), ...apps.map((app) => app.id)];
  const orderedVisibleTabKeys = tabOrder.filter((key) => visibleTabKeys.includes(key));
  const setVisibleTabOrder = (nextVisibleOrder: string[], persist: boolean) => {
    const next = mergeVisibleTabOrder(tabOrderRef.current, visibleTabKeys, nextVisibleOrder);
    tabOrderRef.current = next;
    setTabOrder(next);
    if (!persist) return;
    viewSettings.setItem(SIDEBAR_TAB_ORDER_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(SIDEBAR_TAB_ORDER_EVENT));
  };
  const moveVisibleTab = (key: string, targetKey: string, afterTarget: boolean, persist: boolean) => {
    if (key === targetKey) return;
    const current = tabOrderRef.current.filter((candidate) => visibleTabKeys.includes(candidate));
    const withoutDragged = current.filter((candidate) => candidate !== key);
    const targetIndex = withoutDragged.indexOf(targetKey);
    if (targetIndex < 0) return;
    withoutDragged.splice(targetIndex + (afterTarget ? 1 : 0), 0, key);
    if (withoutDragged.every((candidate, index) => candidate === current[index])) {
      return;
    }
    setVisibleTabOrder(withoutDragged, persist);
  };
  const startTabDrag = (event: React.PointerEvent, key: string) => {
    if (face !== "open" || event.button !== 0 || (event.target as Element).closest("button")) {
      return;
    }
    dragCleanupRef.current?.();
    const owner = event.currentTarget as HTMLElement;
    const pointerId = event.pointerId;
    const startX = event.clientX;
    const startY = event.clientY;
    const dragThreshold = event.pointerType === "touch" ? 8 : 5;
    const previousUserSelect = document.body.style.userSelect;
    const previousCursor = document.body.style.cursor;
    let active = false;
    const onMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      if (
        !active &&
        Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) < dragThreshold
      ) {
        return;
      }
      if (!active) {
        active = true;
        setDraggedTab(key);
        document.body.style.userSelect = "none";
        document.body.style.cursor = "grabbing";
        try {
          owner.setPointerCapture(pointerId);
        } catch {}
      }
      moveEvent.preventDefault();
      const target = document
        .elementFromPoint(moveEvent.clientX, moveEvent.clientY)
        ?.closest<HTMLElement>("[data-sidebar-tab]");
      const targetKey = target?.dataset.sidebarTab;
      if (!targetKey || targetKey === key || !visibleTabKeys.includes(targetKey)) {
        return;
      }
      const rect = target.getBoundingClientRect();
      moveVisibleTab(key, targetKey, moveEvent.clientY >= rect.top + rect.height / 2, false);
    };
    const cleanup = () => {
      document.body.style.userSelect = previousUserSelect;
      document.body.style.cursor = previousCursor;
      if (active) setDraggedTab(null);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onDrop);
      window.removeEventListener("pointercancel", onCancel);
      try {
        if (owner.hasPointerCapture(pointerId)) {
          owner.releasePointerCapture(pointerId);
        }
      } catch {}
      dragCleanupRef.current = null;
    };
    const onDrop = (dropEvent: PointerEvent) => {
      if (dropEvent.pointerId !== pointerId) return;
      if (active) {
        suppressTabClickRef.current = true;
        window.setTimeout(() => {
          suppressTabClickRef.current = false;
        }, 0);
        const next = tabOrderRef.current;
        viewSettings.setItem(SIDEBAR_TAB_ORDER_KEY, JSON.stringify(next));
        window.dispatchEvent(new Event(SIDEBAR_TAB_ORDER_EVENT));
      }
      cleanup();
    };
    const onCancel = (cancelEvent: PointerEvent) => {
      if (cancelEvent.pointerId === pointerId) cleanup();
    };
    dragCleanupRef.current = cleanup;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onDrop);
    window.addEventListener("pointercancel", onCancel);
  };
  const onTabLinkKeyDown = (event: React.KeyboardEvent, key: string) => {
    if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const current = tabOrderRef.current.filter((candidate) => visibleTabKeys.includes(candidate));
    const index = current.indexOf(key);
    const targetIndex = event.key === "ArrowUp" ? index - 1 : index + 1;
    const target = current[targetIndex];
    if (!target) return;
    moveVisibleTab(key, target, event.key === "ArrowDown", true);
  };
  const tabLinkInteraction = (key: string) => ({
    onClick: (event: React.MouseEvent) => {
      if (suppressTabClickRef.current) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    onKeyDown: (event: React.KeyboardEvent) => onTabLinkKeyDown(event, key),
    "aria-keyshortcuts": "Alt+ArrowUp Alt+ArrowDown",
  });
  return (
    <>
      <div
        data-sidebar-column
        data-motion={motion ? "" : undefined}
        inert={displayMode === "hidden"}
        className={`relative hidden md:my-2 md:ml-[var(--drawer-ml)] md:flex md:h-[calc(100%-16px-env(safe-area-inset-bottom))] md:w-[var(--drawer-box-w)] md:flex-none md:flex-col md:self-start motion-reduce:transition-none ${motion}`}
        style={
          {
            "--drawer-box-w": booted ? `${faceW}px` : "var(--boot-notes-w, 320px)",
            "--drawer-h": booted
              ? face === "compact"
                ? `${compactH}px`
                : "100%"
              : "var(--boot-notes-h, 100%)",
            "--getting-started-w": face === "compact" ? "18rem" : `${shownW}px`,
            "--guide-width-duration": resizing || !motionReady ? "0ms" : "300ms",
            "--drawer-ml": booted
              ? displayMode === "hidden"
                ? `-${faceW + 12}px`
                : "8px"
              : "var(--boot-notes-ml, 8px)",
            "--drawer-inner-w": booted ? `${shownW - 2}px` : "var(--boot-notes-inner, 318px)",
          } as React.CSSProperties
        }
      >
        <div data-sidebar-panel-slot className="relative min-h-0 flex-1">
          <aside
            data-side-drawer={displayMode}
            data-face={face}
            inert={displayMode === "hidden"}
            className={`relative z-10 flex h-[var(--drawer-h)] max-h-full w-full flex-col overflow-hidden rounded-corner border border-line-strong bg-surface motion-reduce:transition-none ${displayMode === "hidden" ? "opacity-0" : "opacity-100"} ${motion}`}
          >
            <div
              data-sidebar-profile
              className={`shrink-0 ${face === "open" ? "md:w-[var(--drawer-inner-w)]" : ""}`}
            >
              <LocalProfile compact={face !== "open"} />
            </div>

            <nav
              ref={navRef}
              data-drawer-menu
              inert={displayMode === "hidden"}
              className={`${HIGHLIGHT.group} ${"flex"} min-h-0 flex-col overflow-y-auto px-2 pt-1.5 ${face === "compact" ? "scrollbar-hidden" : ""}`}
            >
              {orderedVisibleTabKeys.map((key) => {
                const link = LINKS.find((candidate) => candidate.key === key);
                if (!link) {
                  const app = apps.find((candidate) => candidate.id === key);
                  if (!app) return null;
                  const active = pathname === app.href;
                  return (
                    <div
                      key={app.href}
                      data-sidebar-tab={app.id}
                      onPointerDown={(event) => startTabDrag(event, app.id)}
                      className={`group relative my-0.5 flex h-8 shrink-0 items-center overflow-hidden rounded-corner ${HIGHLIGHT.row(active)} ${face === "open" ? "touch-none cursor-grab active:cursor-grabbing" : ""} ${draggedTab === app.id ? "opacity-60" : ""}`}
                    >
                      <Link
                        href={app.href}
                        draggable={false}
                        data-menu-nav={app.id}
                        aria-label={ta(app.name)}
                        title={ta(app.name)}
                        {...tabLinkInteraction(app.id)}
                        className="flex h-full min-w-0 flex-1 items-center gap-2 overflow-hidden px-2"
                      >
                        <span className={`shrink-0 ${active ? "text-ink" : "text-ink-2"}`}>
                          <PixelIcon name={app.icon} />
                        </span>
                        <span
                          className={`whitespace-nowrap text-sm text-ink ${
                            motionReady
                              ? "transition-opacity duration-150 motion-reduce:transition-none"
                              : ""
                          } ${face === "open" ? "opacity-100 delay-100" : "opacity-0"}`}
                        >
                          {ta(app.name)}
                        </span>
                      </Link>
                    </div>
                  );
                }
                const { active } = navActive(link, pathname, draftFace);
                const bootFace = "";
                const content = (
                  <>
                    <span className={`shrink-0 ${active ? "text-ink" : "text-ink-2"}`}>
                      <PixelIcon name={"icon" in link ? link.icon : link.key} />
                    </span>
                    <span
                      className={`whitespace-nowrap text-sm text-ink ${
                        motionReady
                          ? "transition-opacity duration-150 motion-reduce:transition-none"
                          : ""
                      } ${face === "open" ? "opacity-100 delay-100" : "opacity-0"}`}
                    >
                      {t(link.key)}
                    </span>
                  </>
                );
                if (link.key === "notes") {
                  return (
                    <div
                      key={link.href}
                      data-notes-nav-row
                      data-sidebar-tab={link.key}
                      onPointerDown={(event) => startTabDrag(event, link.key)}
                      className={`nav-row-action-host group relative my-0.5 flex h-8 shrink-0 items-center overflow-hidden rounded-corner ${HIGHLIGHT.row(active)} ${face === "open" ? "touch-none cursor-grab active:cursor-grabbing" : ""} ${draggedTab === link.key ? "opacity-60" : ""}${bootFace}`}
                    >
                      <Link
                        href={link.href}
                        draggable={false}
                        data-menu-nav={link.key}
                        aria-label={t(link.key)}
                        title={t(link.key)}
                        {...tabLinkInteraction(link.key)}
                        className="flex h-full min-w-0 flex-1 items-center gap-2 overflow-hidden px-2"
                      >
                        {content}
                      </Link>
                      <button
                        type="button"
                        data-notes-new
                        aria-label={tc("newFromNotes")}
                        title={tc("newFromNotes")}
                        aria-expanded={Boolean(newAnchor)}
                        onClick={(event) => {
                          event.stopPropagation();
                          const rect = event.currentTarget.getBoundingClientRect();
                          setNewAnchor((current) =>
                            current
                              ? null
                              : {
                                  left: rect.left,
                                  right: rect.right,
                                  top: rect.top,
                                  bottom: rect.bottom,
                                },
                          );
                        }}
                        className={`nav-row-action absolute right-1 inline-flex h-6 w-6 items-center justify-center rounded-corner-sm hover:bg-line hover:text-ink focus:opacity-100 ${
                          newAnchor
                            ? "bg-line text-ink opacity-100"
                            : face === "open"
                              ? "text-ink-2 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
                              : "pointer-events-none text-ink-2 opacity-0"
                        } ${motionReady ? "transition-opacity duration-150 motion-reduce:transition-none" : ""}`}
                      >
                        <PixelIcon name="write" size={14} />
                        <span className="nav-row-action-label whitespace-nowrap text-xs">
                          {t("write")}
                        </span>
                      </button>
                    </div>
                  );
                }
                if (link.key === "mind") {
                  return (
                    <div
                      key={link.href}
                      data-mind-nav-row
                      data-sidebar-tab={link.key}
                      onPointerDown={(event) => startTabDrag(event, link.key)}
                      className={`nav-row-action-host group relative my-0.5 flex h-8 shrink-0 items-center overflow-hidden rounded-corner ${HIGHLIGHT.row(active)} ${face === "open" ? "touch-none cursor-grab active:cursor-grabbing" : ""} ${draggedTab === link.key ? "opacity-60" : ""}${bootFace}`}
                    >
                      <Link
                        href={link.href}
                        draggable={false}
                        data-menu-nav={link.key}
                        aria-label={t(link.key)}
                        title={t(link.key)}
                        {...tabLinkInteraction(link.key)}
                        className="flex h-full min-w-0 flex-1 items-center gap-2 overflow-hidden px-2"
                      >
                        {content}
                      </Link>
                      {chatOn && (
                        <button
                          type="button"
                          data-mind-new-chat
                          aria-label={tc("newChat")}
                          title={tc("newChat")}
                          onClick={(event) => {
                            event.stopPropagation();
                            router.push("/chat");
                          }}
                          className={`nav-row-action absolute right-1 inline-flex h-6 w-6 items-center justify-center rounded-corner-sm text-ink-2 hover:bg-line hover:text-ink focus:opacity-100 ${
                            face === "open"
                              ? "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
                              : "pointer-events-none opacity-0"
                          } ${motionReady ? "transition-opacity duration-150 motion-reduce:transition-none" : ""}`}
                        >
                          <PixelIcon name="chat" size={14} />
                          <span className="nav-row-action-label whitespace-nowrap text-xs">
                            {t("chat")}
                          </span>
                        </button>
                      )}
                    </div>
                  );
                }
                return null;
              })}
            </nav>

            <div
              data-sidebar-list
              inert={displayMode !== "open"}
              className={`flex-1 flex-col md:w-[var(--drawer-inner-w)] md:shrink-0 ${"flex"} ${face === "open" ? "min-h-0" : "min-h-2"} ${
                motionReady ? "md:transition-opacity md:duration-150 motion-reduce:transition-none" : ""
              } ${face === "open" ? "md:delay-100 md:opacity-100" : "md:opacity-0"}`}
            >
              {isDesktop && (
                <>
                  <div data-corpus-divider className="mx-3 mt-1.5 shrink-0 border-t border-line" />
                  <CorpusPane />
                </>
              )}
            </div>
          </aside>

          <div
            onPointerDown={startResize}
            data-divider="notes"
            className={`absolute -right-1 top-0 z-20 hidden h-[var(--drawer-h)] max-h-full w-1 bg-transparent ${mode === "open" ? "cursor-col-resize" : ""} ${displayMode !== "hidden" ? "md:block" : ""}`}
            title={mode === "open" ? tc("dragResizeNotes") : undefined}
          >
            <button
              type="button"
              data-collapse-notes
              onPointerDown={(event) => event.stopPropagation()}
              onClick={toggleCompact}
              aria-label={mode === "compact" ? tc("expandSidebar") : tc("collapseSidebar")}
              title={mode === "compact" ? tc("expandSidebar") : tc("collapseSidebar")}
              className={`group absolute left-[calc(50%+8px)] top-[var(--handle-top)] z-10 flex h-12 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center text-ink-2 hover:text-ink motion-reduce:transition-none ${motionReady ? "md:motion-safe:transition-[top] md:motion-safe:duration-300 md:ease-out" : ""}`}
              style={
                {
                  "--handle-top": "50%",
                } as React.CSSProperties
              }
            >
              <span className="relative flex h-4 w-4 items-center justify-center">
                <span className="absolute flex items-center transition-opacity duration-150 group-hover:opacity-0 motion-reduce:transition-none">
                  <PixelIcon name="handle" size={16} />
                </span>
                <span className="absolute flex items-center opacity-0 transition-opacity duration-150 group-hover:opacity-100 motion-reduce:transition-none">
                  <PixelIcon name={mode === "compact" ? "chevronRight" : "chevronLeft"} size={14} />
                </span>
              </span>
            </button>
          </div>
        </div>
      </div>
      <div
        aria-hidden
        className={`hidden w-1 shrink-0 ${displayMode !== "hidden" ? "md:block" : ""}`}
      />
      <NavRowNewMenu anchor={newAnchor} onClose={() => setNewAnchor(null)} />
    </>
  );
}
