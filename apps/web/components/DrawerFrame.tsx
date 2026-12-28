"use client";
import { viewSettings } from "@/lib/view-settings";

import { isComposingKey } from "@/lib/keyboard";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { DRAWER } from "@/lib/ui";
import { useIsDesktop } from "@/lib/useIsDesktop";
import { DUO, isSpread, useDuoPosture } from "@/lib/duo";
import { useDialog } from "@/lib/useDialog";
import { topOverlay } from "@/lib/overlaystack";
import { LAYER } from "@/lib/layers";
const PANE_FLOOR = 300;
const PANE_DIVIDER = 4;
const PANE_CHROME = 12;
export function DrawerFrame<T>({
  subject,
  hookOf,
  ariaLabelOf,
  alive,
  widthKey,
  contentFloor = 320,
  fill = false,
  animateOpen = false,
  contentOverlap = 0,
  onClose,
  inner,
  children,
}: {
  subject: T | null;
  hookOf: (held: T) => Record<string, string>;
  ariaLabelOf: (held: T) => string;
  alive?: (held: T) => boolean;
  widthKey: string;
  contentFloor?: number;
  fill?: boolean;
  animateOpen?: boolean;
  contentOverlap?: number;
  onClose: () => void;
  inner: (
    held: T,
    view: {
      paneFits: boolean;
      shown: boolean;
    },
  ) => ReactNode;
  children: (
    contentRoom: number | null,
    view: {
      paneFits: boolean;
      shown: boolean;
    },
  ) => ReactNode;
}) {
  const isDesktop = useIsDesktop();
  const paneOverlap = Math.max(0, contentOverlap);
  const [previewW, setPreviewW] = useState(400);
  const previewWRef = useRef(400);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<number | null>(null);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const read = () => setRoom(Math.round(el.getBoundingClientRect().width));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const paneFits = isDesktop && (room === null || room >= PANE_FLOOR + PANE_CHROME + contentFloor);
  const duo = useDuoPosture();
  const duoPaneW = isSpread(duo) ? (duo === "book" ? DUO.paneBox.book : DUO.paneBox.flat) : null;
  const paneW =
    duoPaneW ??
    (room === null
      ? previewW
      : Math.max(PANE_FLOOR, Math.min(previewW, room - contentFloor - PANE_CHROME)));
  const [held, setHeld] = useState<T | null>(null);
  const [paneShown, setPaneShown] = useState(false);
  const [paneResizing, setPaneResizing] = useState(false);
  const contentRoom = room === null ? null : paneFits && held ? room - paneW - PANE_CHROME : room;
  const mountedAt = useRef(typeof performance !== "undefined" ? performance.now() : 0);
  useEffect(() => {
    if (subject) {
      setHeld(subject);
      return;
    }
    setPaneShown(false);
    const end = window.setTimeout(() => setHeld(null), 360);
    return () => window.clearTimeout(end);
  }, [subject]);
  useEffect(() => {
    if (!subject || !held || paneShown) return;
    if (!animateOpen && performance.now() - mountedAt.current < 800) {
      setPaneShown(true);
      return;
    }
    let innerRaf = 0;
    const outer = requestAnimationFrame(() => {
      innerRaf = requestAnimationFrame(() => setPaneShown(true));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(innerRaf);
    };
  }, [subject, held, paneShown, animateOpen]);
  useEffect(() => {
    if (!subject) return;
    const onKey = (event: KeyboardEvent) => {
      if (isComposingKey(event)) return;
      if (event.key === "Escape" && !topOverlay()) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [subject, onClose]);
  useEffect(() => {
    const saved = Number(viewSettings.getItem(widthKey));
    if (saved >= PANE_FLOOR) {
      previewWRef.current = saved;
      setPreviewW(saved);
    }
  }, [widthKey]);
  const startResize = (event: React.PointerEvent) => {
    if (duoPaneW !== null) return;
    event.preventDefault();
    setPaneResizing(true);
    const onMove = (e: PointerEvent) => {
      const span = wrapRef.current?.getBoundingClientRect().width ?? 0;
      const max = Math.max(PANE_FLOOR, Math.min(640, span - contentFloor - PANE_CHROME));
      const next = Math.min(Math.max(window.innerWidth - e.clientX - 8, PANE_FLOOR), max);
      previewWRef.current = next;
      setPreviewW(next);
    };
    const detach = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    const onUp = () => {
      detach();
      setPaneResizing(false);
      viewSettings.setItem(widthKey, String(Math.round(previewWRef.current)));
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };
  const live = held !== null && (alive ? alive(held) : true);
  const sheetRef = useRef<HTMLElement>(null);
  useDialog(sheetRef, onClose, { level: LAYER.panel, enabled: Boolean(held && live && !paneFits) });
  return (
    <div ref={wrapRef} className="flex min-h-0 flex-1 [&>[data-tab-page]]:min-w-0">
      {children(contentRoom, {
        paneFits: Boolean(held && paneFits),
        shown: paneShown,
      })}
      {held && live && paneFits && (
        <>
          <div
            onPointerDown={paneShown ? startResize : undefined}
            data-drawer-divider
            aria-hidden={!paneShown}
            className={`relative z-[2] w-1 shrink-0 bg-transparent ${paneShown ? "cursor-col-resize" : "pointer-events-none"}`}
            style={{
              transform:
                paneOverlap > PANE_DIVIDER ? `translateX(-${paneOverlap - PANE_DIVIDER}px)` : undefined,
            }}
          />

          <aside
            {...hookOf(held)}
            data-right-drawer-shown={paneShown}
            data-drawer-entry={animateOpen ? "interactive" : "arrival"}
            data-drawer-content-overlap={paneOverlap || undefined}
            onTransitionEnd={(event) => {
              if (
                event.target === event.currentTarget &&
                event.propertyName === "margin-right" &&
                !paneShown
              ) {
                setHeld(null);
              }
            }}
            className={`relative z-[1] my-2 flex shrink-0 flex-col overflow-hidden rounded-corner border border-line-strong bg-surface ${paneShown ? "opacity-100" : "opacity-0"} ${
              paneResizing
                ? ""
                : "transition-[width,margin-right,opacity] duration-300 ease-[ease-out] motion-reduce:transition-none"
            }`}
            style={{
              width: paneW,
              marginLeft: paneOverlap ? -paneOverlap : undefined,
              marginRight: paneShown ? 8 : -(paneW + PANE_DIVIDER - paneOverlap),
            }}
          >
            {inner(held, { paneFits, shown: paneShown })}
          </aside>
        </>
      )}
      {held && live && !paneFits && (
        <>
          <div className={DRAWER.catcher} onClick={onClose} />
          <aside
            {...hookOf(held)}
            data-right-drawer-shown={isDesktop && paneShown}
            data-drawer-entry={animateOpen ? "interactive" : "arrival"}
            role="dialog"
            ref={sheetRef}
            tabIndex={-1}
            aria-modal="true"
            aria-label={ariaLabelOf(held)}
            onTransitionEnd={(event) => {
              if (
                event.target === event.currentTarget &&
                event.propertyName === "transform" &&
                !paneShown
              ) {
                setHeld(null);
              }
            }}
            className={DRAWER.sheet({
              desktop: isDesktop,
              shown: paneShown,
              fill: fill && !isDesktop,
            })}
          >
            {inner(held, { paneFits, shown: paneShown })}
          </aside>
        </>
      )}
    </div>
  );
}
