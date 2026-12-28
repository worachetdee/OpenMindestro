"use client";
import { viewSettings } from "@/lib/view-settings";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "@/lib/router";
import { useCompact } from "@/lib/compact";
import { CorpusPane } from "./CorpusPane";
import { EditorPane } from "@/components/EditorPane";
import { MindDrawerEditor } from "@/components/MindDrawerEditor";
import { MindSpace } from "@/components/MindSpace";
import { NodePeek } from "@/components/NodePeek";
import { PixelIcon } from "@/components/PixelIcon";
import { useCorpus } from "@/lib/store";
import { useT } from "@/lib/i18n";
import { DUO as MOBILE } from "@/locales/duo";
import { CHROME } from "@/locales/chrome";
import { EV } from "@/lib/events";
import { DUO, publishDuoBookMind, useDuoPosture } from "@/lib/duo";
import { useMindDrawerMorph } from "@/lib/useMindDrawerMorph";
type MindMode = "open" | "compact" | "hidden";
const MIND_COMPACT_W = 260;
const MIND_COMPACT_H = 320;
const EDITOR_MIN = 380;
export function Workspace() {
  const tc = useT(CHROME),
    mobile = useT(MOBILE);
  const { active: compact } = useCompact();
  const { activeId, notes, open, ready } = useCorpus();
  const [expectDraft, setExpectDraft] = useState(false);
  const router = useRouter();
  const duo = useDuoPosture();
  const book = duo === "book";
  const half = book || duo === "desk";
  const [reference, setReference] = useState<"notes" | "mind">("notes");
  const [mindMode, setMindModeState] = useState<MindMode>("open");
  const mindModeRef = useRef<MindMode>("open");
  const prevMind = useRef<Exclude<MindMode, "hidden">>("open");
  const [mindWidth, setMindWidth] = useState(384);
  const [mindDrawerNoteId, setMindDrawerNoteId] = useState<string | null>(null);
  const mindDrawerNote = mindDrawerNoteId
    ? (notes.find((note) => note.id === mindDrawerNoteId) ?? null)
    : null;
  const morphMindDrawer = useMindDrawerMorph();
  const previewMindNote = useCallback(
    (id: string) => {
      if (id === activeId) return;
      morphMindDrawer(() => setMindDrawerNoteId(id), "open");
    },
    [activeId, morphMindDrawer],
  );
  const closeMindNote = useCallback(
    () => morphMindDrawer(() => setMindDrawerNoteId(null), "close"),
    [morphMindDrawer],
  );
  const [resizing, setResizing] = useState(false);
  const mindWidthRef = useRef(384);
  const applyMind = (next: MindMode) => {
    if (mindModeRef.current !== "hidden") {
      prevMind.current = mindModeRef.current as Exclude<MindMode, "hidden">;
    }
    mindModeRef.current = next;
    viewSettings.setItem("om-mind", next);
    viewSettings.setItem("om-mind-prev", prevMind.current);
    setMindModeState(next);
  };
  const toggleMindCompact = () => applyMind(mindModeRef.current === "compact" ? "open" : "compact");
  const toggleMindHidden = () =>
    applyMind(mindModeRef.current === "hidden" ? prevMind.current : "hidden");
  const fit = useCallback(() => {
    if (window.innerWidth < 768) return;
    const drawerW =
      parseInt(getComputedStyle(document.documentElement).getPropertyValue("--drawer-w")) || 0;
    const mode = historyLiveRef.current ? "open" : mindModeRef.current;
    if (mode === "open") {
      const budget = Math.max(260, window.innerWidth - drawerW - EDITOR_MIN - 4);
      setMindWidth(Math.min(mindWidthRef.current, budget));
    }
    const duoSpread = ["open-land", "book"].includes(document.documentElement.dataset.duo ?? "");
    const paneFloor = duoSpread
      ? 0
      : mode === "open"
        ? 260 + 12
        : mode === "compact"
          ? MIND_COMPACT_W + 12
          : 0;
    const maxDrawer = Math.max(0, window.innerWidth - EDITOR_MIN - paneFloor - 4);
    window.dispatchEvent(new CustomEvent(EV.squeeze, { detail: maxDrawer }));
  }, []);
  const useClientLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
  const [booted, setBooted] = useState(false);
  useClientLayoutEffect(() => {
    const savedMindPrev = viewSettings.getItem("om-mind-prev");
    if (savedMindPrev === "open" || savedMindPrev === "compact") {
      prevMind.current = savedMindPrev;
    }
    const savedMindMode = viewSettings.getItem("om-mind");
    if (savedMindMode === "open" || savedMindMode === "compact" || savedMindMode === "hidden") {
      mindModeRef.current = savedMindMode;
      if (savedMindMode !== "hidden") prevMind.current = savedMindMode;
      setMindModeState(savedMindMode);
    } else if (viewSettings.getItem("om-show-mind") === "off") {
      mindModeRef.current = "hidden";
      setMindModeState("hidden");
    }
    const savedMind = Number(viewSettings.getItem("om-pane-width"));
    if (savedMind >= 300) mindWidthRef.current = savedMind;
    setExpectDraft(viewSettings.getItem("om-active-note") === "@draft");
    setBooted(true);
    fit();
    window.addEventListener("resize", fit);
    window.addEventListener(EV.layout, fit);
    return () => {
      window.removeEventListener("resize", fit);
      window.removeEventListener(EV.layout, fit);
    };
  }, [fit]);
  useEffect(() => {
    fit();
  }, [mindMode, fit]);
  useEffect(() => {
    const onToggle = (event: Event) => {
      const pane = (event as CustomEvent).detail;
      if (pane !== "mind") return;
      event.preventDefault();
      if (half) setReference((current) => (current === "notes" ? "mind" : "notes"));
      else if (compact) router.push("/mind");
      else toggleMindHidden();
    };
    window.addEventListener(EV.togglePane, onToggle);
    return () => {
      window.removeEventListener(EV.togglePane, onToggle);
    };
  }, [half, compact, router]);
  const [mindLive, setMindLive] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    let timer: ReturnType<typeof setTimeout> | null = null;
    const sync = () => {
      const saved = viewSettings.getItem("om-mind");
      const wantsMind = saved
        ? saved === "open" || (half && saved === "compact")
        : viewSettings.getItem("om-show-mind") !== "off";
      const target = half
        ? reference === "mind"
        : !compact && mq.matches && wantsMind && Boolean(activeId);
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (target) {
        setMindLive(true);
      } else {
        timer = setTimeout(() => setMindLive(false), 320);
      }
    };
    sync();
    mq.addEventListener("change", sync);
    return () => {
      if (timer) clearTimeout(timer);
      mq.removeEventListener("change", sync);
    };
  }, [mindMode, activeId, half, duo, compact, reference]);
  const startMindResize = useCallback((event: React.PointerEvent) => {
    if (mindModeRef.current !== "open" && !historyLiveRef.current) return;
    event.preventDefault();
    setResizing(true);
    const onMove = (e: PointerEvent) => {
      const other =
        parseInt(getComputedStyle(document.documentElement).getPropertyValue("--drawer-w")) || 0;
      const max = Math.max(260, window.innerWidth - EDITOR_MIN - other - 8);
      const width = Math.min(Math.max(window.innerWidth - e.clientX, 260), Math.min(820, max));
      mindWidthRef.current = width;
      setMindWidth(width);
    };
    const detach = () => {
      setResizing(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
    };
    const onUp = () => {
      detach();
      viewSettings.setItem("om-pane-width", String(Math.round(mindWidthRef.current)));
    };
    const onCancel = () => detach();
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  }, []);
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
  const paneMotion =
    resizing || !motionReady
      ? ""
      : "md:motion-safe:transition-[width,height,margin-right,opacity] md:motion-safe:duration-300 md:ease-out";
  const mindDisplay: MindMode = ready
    ? activeId
      ? mindMode
      : "hidden"
    : expectDraft
      ? "hidden"
      : mindMode;
  const mindFace = mindMode === "hidden" ? prevMind.current : mindMode;
  const [historyLive, setHistoryLive] = useState(false);
  const historyLiveRef = useRef(false);
  historyLiveRef.current = historyLive;
  useEffect(() => {
    const onHistory = (e: Event) => setHistoryLive(Boolean((e as CustomEvent).detail));
    window.addEventListener(EV.history, onHistory);
    return () => window.removeEventListener(EV.history, onHistory);
  }, []);
  const paneFace = historyLive || half ? "open" : mindFace;
  const paneDisplay = half || historyLive ? "open" : compact ? "hidden" : mindDisplay;
  const paneFaceW =
    book || duo === "open-land"
      ? DUO.paneBox.book
      : paneFace === "compact"
        ? MIND_COMPACT_W
        : mindWidth;
  const halfMind = half && paneDisplay !== "hidden";
  useClientLayoutEffect(() => {
    if (!duo && document.documentElement.dataset.duo) return;
    publishDuoBookMind(halfMind);
    return () => publishDuoBookMind(false);
  }, [duo, halfMind]);
  return (
    <>
      <main className="motion-page flex min-h-0 flex-1 flex-col md:flex-row">
        <div
          data-editor-column
          className="flex min-h-0 min-w-0 flex-1 md:min-w-[380px] md:px-[var(--pane-gap)]"
        >
          <EditorPane />
        </div>

        <div
          onPointerDown={startMindResize}
          data-divider="mind"
          className={`relative hidden w-1 shrink-0 bg-transparent ${paneDisplay === "open" ? "cursor-col-resize" : ""} ${paneDisplay !== "hidden" ? "md:block" : ""}`}
          title={mindMode === "open" ? tc("dragResizeMind") : undefined}
        >
          {!historyLive && (
            <button
              type="button"
              data-collapse-mind
              onPointerDown={(event) => event.stopPropagation()}
              onClick={toggleMindCompact}
              aria-label={mindMode === "compact" ? tc("expandMind") : tc("collapseMindMinimap")}
              title={mindMode === "compact" ? tc("expandMind") : tc("collapseMindMinimap")}
              className={`group absolute left-[calc(50%-8px)] top-[var(--handle-top)] z-10 flex h-12 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center text-ink-2 hover:text-ink motion-reduce:transition-none ${
                motionReady
                  ? "md:motion-safe:transition-[top] md:motion-safe:duration-300 md:ease-out"
                  : ""
              }`}
              style={
                {
                  "--handle-top": booted
                    ? mindMode === "compact"
                      ? `${8 + MIND_COMPACT_H / 2}px`
                      : "50%"
                    : "var(--boot-mind-ht, 50%)",
                } as React.CSSProperties
              }
            >
              <span className="relative flex h-4 w-4 items-center justify-center">
                <span className="absolute flex items-center transition-opacity duration-150 group-hover:opacity-0 motion-reduce:transition-none">
                  <PixelIcon name="handle" size={16} />
                </span>
                <span className="absolute flex items-center opacity-0 transition-opacity duration-150 group-hover:opacity-100 motion-reduce:transition-none">
                  <PixelIcon
                    name={mindMode === "compact" ? "chevronLeft" : "chevronRight"}
                    size={14}
                  />
                </span>
              </span>
            </button>
          )}
        </div>

        <aside
          data-mind-pane={paneDisplay}
          data-reference={half ? reference : undefined}
          inert={paneDisplay === "hidden"}
          className={`hidden relative min-h-0 w-full flex-1 flex-col bg-surface md:my-2 md:mr-[var(--mind-mr)] md:flex md:h-[var(--mind-h)] md:w-[var(--mind-w)] md:flex-none md:self-start md:overflow-hidden md:rounded-corner md:border md:border-line-strong ${paneDisplay === "hidden" ? "md:opacity-0" : "md:opacity-100"} ${paneMotion}`}
          style={
            {
              "--mind-w": booted ? `${paneFaceW}px` : "var(--boot-mind-w, 384px)",
              "--mind-h": booted
                ? paneFace === "compact"
                  ? `${MIND_COMPACT_H}px`
                  : "calc(100% - 16px)"
                : "var(--boot-mind-h, calc(100% - 16px))",
              "--mind-mr": booted
                ? paneDisplay === "hidden"
                  ? `-${paneFaceW + 12}px`
                  : "8px"
                : "var(--boot-mind-mr, 8px)",
            } as React.CSSProperties
          }
        >
          {half && !historyLive && (
            <header
              data-reference-header
              className="flex shrink-0 items-center justify-between border-b border-line px-3"
            >
              <h2 className="mr-auto truncate px-2 text-base font-semibold">
                {mobile("reference")}
              </h2>
              <div className="flex items-center gap-1">
                {(["notes", "mind"] as const).map((view) => (
                  <button
                    type="button"
                    key={view}
                    data-reference-view={view}
                    aria-pressed={reference === view}
                    onClick={() => {
                      setReference(view);
                      setMindDrawerNoteId(null);
                    }}
                    className="min-h-11 px-3 text-sm text-ink-2 aria-pressed:font-semibold aria-pressed:text-ink"
                  >
                    {mobile(view === "notes" ? "list" : "map")}
                  </button>
                ))}
              </div>
              {reference === "notes" && (
                <button
                  type="button"
                  data-reference-search
                  className="grid size-11 place-items-center"
                  aria-label={tc("searchAll")}
                  onClick={() => window.dispatchEvent(new Event(EV.search))}
                >
                  <PixelIcon name="search" size={17} />
                </button>
              )}
            </header>
          )}
          {historyLive ? (
            <div data-mind-aside className="flex min-h-0 flex-1 flex-col" />
          ) : half && reference === "notes" ? (
            <CorpusPane />
          ) : paneFace === "compact" ? (
            <NodePeek onExpand={toggleMindCompact} visible={paneDisplay !== "hidden"} />
          ) : mindLive ? (
            <div className="relative min-h-0 flex-1">
              <MindSpace
                variant="pane"
                drawerEditing={Boolean(mindDrawerNote)}
                drawerNoteId={mindDrawerNote?.id ?? null}
                onPreview={previewMindNote}
                onFull={() => router.push("/mind")}
              />
              {mindDrawerNote && (
                <MindDrawerEditor
                  note={mindDrawerNote}
                  onBack={closeMindNote}
                  onOpenNote={previewMindNote}
                  onOpenInEditor={(id) => {
                    morphMindDrawer(() => {
                      open(id);
                      setMindDrawerNoteId(null);
                    }, "close");
                  }}
                />
              )}
            </div>
          ) : (
            <div className="min-h-0 flex-1" />
          )}
        </aside>
      </main>
    </>
  );
}
