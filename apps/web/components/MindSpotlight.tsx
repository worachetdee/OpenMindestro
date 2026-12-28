"use client";
import { isComposingKey } from "@/lib/keyboard";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { PixelIcon } from "@/components/PixelIcon";
import type { CorpusNote } from "@/lib/corpus";
import { snippet } from "@/lib/text";
import { useT } from "@/lib/i18n";
import { MIND } from "@/locales/mind";
const CAP = 5;
const EDGE = 8;
const GAP = 8;
interface Row {
  id: string;
  title: string;
  sub: string;
}
export function MindSpotlight({
  notes,
  open,
  initial,
  onOpen,
  onQuery,
  onPick,
  onClose,
}: {
  notes: CorpusNote[];
  open: boolean;
  initial: string;
  onOpen: () => void;
  onQuery: (q: string) => void;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const tm = useT(MIND);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{
    left: number;
    top: number;
    maxHeight: number;
  } | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const controlRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef(false);
  useLayoutEffect(() => {
    const wasOpen = wasOpenRef.current;
    wasOpenRef.current = open;
    if (open && !wasOpen) {
      setQ(initial);
      setActive(0);
      const input = inputRef.current;
      if (input) {
        input.focus({ preventScroll: true });
        const end = input.value.length;
        input.setSelectionRange(end, end);
      }
    } else if (!open && wasOpen) {
      setQ("");
      setPos(null);
    }
  }, [open, initial]);
  useEffect(() => {
    onQuery(open ? q : "");
  }, [open, q, onQuery]);
  const rows = useMemo<Row[]>(() => {
    const query = q.trim().toLowerCase();
    const face = (note: CorpusNote): Row => ({
      id: note.id,
      title: note.title || "Untitled",
      sub: snippet(note.content_md),
    });
    if (!query) {
      return [...notes]
        .sort((a, b) => b.updated_at - a.updated_at)
        .slice(0, CAP)
        .map(face);
    }
    return notes
      .map((note) => {
        const title = (note.title || "").toLowerCase();
        const score = title.startsWith(query)
          ? 3
          : title.includes(query)
            ? 2
            : note.content_md.toLowerCase().includes(query)
              ? 1
              : 0;
        return { note, score };
      })
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score || b.note.updated_at - a.note.updated_at)
      .slice(0, CAP)
      .map(({ note }) => face(note));
  }, [q, notes]);
  useEffect(() => {
    setActive((index) => (index >= rows.length ? 0 : index));
  }, [rows.length]);
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const control = controlRef.current?.closest("[data-space-top-controls]");
      const panel = panelRef.current;
      if (!(control instanceof HTMLElement) || !panel) return;
      const anchor = control.getBoundingClientRect();
      const rect = panel.getBoundingClientRect();
      const left = Math.min(
        Math.max(EDGE, anchor.left + (anchor.width - rect.width) / 2),
        Math.max(EDGE, innerWidth - rect.width - EDGE),
      );
      const top = anchor.bottom + GAP;
      setPos({
        left,
        top,
        maxHeight: Math.max(96, innerHeight - top - EDGE),
      });
    };
    place();
    window.addEventListener("resize", place);
    const observer = new ResizeObserver(place);
    if (controlRef.current) observer.observe(controlRef.current);
    if (panelRef.current) observer.observe(panelRef.current);
    return () => {
      window.removeEventListener("resize", place);
      observer.disconnect();
    };
  }, [open, rows.length]);
  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (controlRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      onClose();
    };
    document.addEventListener("pointerdown", closeOutside, true);
    return () => document.removeEventListener("pointerdown", closeOutside, true);
  }, [open, onClose]);
  const choose = (row: Row | undefined) => {
    if (!row) return;
    onPick(row.id);
    onClose();
  };
  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (isComposingKey(event.nativeEvent)) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    } else if (rows.length > 0 && event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => (index + 1) % rows.length);
    } else if (rows.length > 0 && event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => (index - 1 + rows.length) % rows.length);
    } else if (rows.length > 0 && event.key === "Enter") {
      event.preventDefault();
      choose(rows[active]);
    }
  };
  const panel =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={panelRef}
            id="mind-spotlight-results"
            data-mind-spotlight
            role="dialog"
            aria-label={tm("spotlightAria")}
            className="motion-pop fixed z-panel flex w-[min(26rem,calc(100vw-1rem))] flex-col overflow-hidden rounded-corner border border-line-strong bg-surface"
            style={
              pos
                ? { left: pos.left, top: pos.top, maxHeight: pos.maxHeight }
                : { left: EDGE, top: EDGE, visibility: "hidden" }
            }
          >
            <div className="min-h-0 flex-1 overflow-y-auto p-1">
              {rows.length === 0 ? (
                <p className="px-2 py-2 text-xs text-ink-2">{tm("spotlightNone")}</p>
              ) : (
                rows.map((row, index) => (
                  <button
                    key={row.id}
                    id={`mind-spotlight-${row.id}`}
                    type="button"
                    data-mind-spotlight-row={row.id}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      choose(row);
                    }}
                    onMouseMove={() => setActive(index)}
                    className={`flex w-full items-baseline gap-2 rounded-corner-sm px-2 py-1.5 text-left text-ink ${index === active ? "bg-spot" : ""}`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{row.title}</span>
                      {row.sub && <span className="block truncate text-2xs text-ink-2">{row.sub}</span>}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>,
          document.body,
        )
      : null;
  return (
    <>
      <div
        ref={controlRef}
        data-mind-spotlight-control
        className={`relative h-7 min-w-0 shrink overflow-hidden rounded-corner-sm transition-[width,background-color,color] duration-200 ease-out motion-reduce:transition-none ${
          open
            ? "w-56 bg-spot text-ink max-md:w-[clamp(7rem,40vw,14rem)]"
            : "w-7 text-ink-2 hover:bg-spot hover:text-ink"
        }`}
      >
        <button
          type="button"
          data-spotlight-open={!open ? "" : undefined}
          tabIndex={open ? -1 : 0}
          aria-hidden={open}
          onClick={onOpen}
          title={tm("spotlight")}
          aria-label={tm("spotlightAria")}
          aria-expanded={open}
          className={`absolute inset-0 flex items-center justify-center transition-[opacity,transform] duration-150 motion-reduce:transition-none ${
            open ? "pointer-events-none scale-75 opacity-0" : "scale-100 opacity-100"
          }`}
        >
          <PixelIcon name="search" size={12} />
        </button>
        <div
          inert={!open}
          className={`absolute inset-0 flex items-center gap-1.5 px-1.5 transition-opacity duration-150 motion-reduce:transition-none ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
        >
          <PixelIcon name="search" size={12} />
          <input
            ref={inputRef}
            type="search"
            data-spotlight-open={open ? "" : undefined}
            data-mind-spotlight-input
            value={q}
            onChange={(event) => setQ(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={tm("spotlight")}
            aria-label={tm("spotlightAria")}
            aria-expanded={open}
            aria-controls={open ? "mind-spotlight-results" : undefined}
            aria-activedescendant={
              open && rows[active] ? `mind-spotlight-${rows[active].id}` : undefined
            }
            className="min-w-0 flex-1 bg-transparent text-xs text-ink outline-none placeholder:text-ink-2"
          />
          {q ? (
            <button
              type="button"
              data-mind-spotlight-clear
              aria-label={tm("spotlightClear")}
              onClick={() => {
                setQ("");
                inputRef.current?.focus();
              }}
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-corner-sm text-ink-2 hover:bg-line hover:text-ink"
            >
              <PixelIcon name="close" size={9} />
            </button>
          ) : null}
        </div>
      </div>
      {panel}
    </>
  );
}
