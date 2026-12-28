"use client";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "@/lib/router";
import { MindSpace } from "@/components/MindSpace";
import { NoteDrawer } from "@/components/NoteDrawer";
import { TabPage } from "@/components/TabPage";
import { useCorpus } from "@/lib/store";
import { DUO, useDuoPosture } from "@/lib/duo";
import { visibleFrame, type MindInset } from "@/lib/mindframe";
export function MindTab() {
  const router = useRouter();
  const { notes, open } = useCorpus();
  const [drawerNoteId, setDrawerNoteId] = useState<string | null>(null);
  const drawerNote = drawerNoteId ? (notes.find((note) => note.id === drawerNoteId) ?? null) : null;
  const drawerOpen = drawerNote !== null;
  const previewNote = useCallback((id: string) => {
    setDrawerNoteId(id);
  }, []);
  const openInEditor = useCallback(
    (id: string) => {
      open(id);
      setDrawerNoteId(null);
      router.push("/write");
    },
    [open, router],
  );
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const layerRef = useRef<HTMLDivElement | null>(null);
  const liveInset = useRef<MindInset>({ left: 0, top: 0, right: 0, bottom: 0, band: null, fit: null });
  const [insetRevision, commitInset] = useState(0);
  const duo = useDuoPosture();
  const measureRef = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    measureRef.current?.();
  }, [duo]);
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const layer = layerRef.current;
    if (!anchor || !layer) return;
    let settleTimer: ReturnType<typeof setTimeout> | null = null;
    let motionFrame = 0;
    let motionUntil = 0;
    let firstMeasure = true;
    const measure = () => {
      const a = anchor.getBoundingClientRect();
      const l = layer.getBoundingClientRect();
      const anchorTop = Math.max(0, Math.round(a.top - l.top));
      const root = document.documentElement;
      const posture = root.dataset.duo;
      const reserveBar = !!root.dataset.compactUi;
      const kb = reserveBar ? parseFloat(getComputedStyle(root).getPropertyValue("--kb")) || 0 : 0;
      let fit: MindInset["fit"] = null;
      const shell = posture ? anchor.closest<HTMLElement>("[data-app-shell]") : null;
      if (shell) {
        const r = shell.getBoundingClientRect();
        const cs = getComputedStyle(shell);
        fit = {
          w: Math.round(r.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)),
          h: Math.round(r.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) + kb),
        };
      }
      const next: MindInset = {
        left: Math.max(0, Math.round(a.left - l.left)),
        top: anchorTop,
        right: Math.max(0, Math.round(l.right - a.right)),
        bottom: reserveBar ? Math.max(0, Math.round(l.bottom - a.bottom - kb)) : 0,
        band:
          posture === "book"
            ? { axis: "x", a: DUO.divisionA - l.left, b: DUO.divisionB - l.left }
            : posture === "desk"
              ? { axis: "y", a: DUO.divisionA - l.top, b: DUO.divisionB - l.top }
              : null,
        fit,
      };
      if (kb > 0 && !firstMeasure) {
        next.bottom = liveInset.current.bottom;
        next.fit = liveInset.current.fit;
      }
      const chromeRight = next.right ?? 0;
      const floorLeft =
        posture === "book" ? Math.max(next.left, Math.round(DUO.divisionB + 8 - l.left)) : next.left;
      const visibleWidth = Math.max(1, l.width - floorLeft - chromeRight);
      layer.style.setProperty("--mind-visible-center-x", `${floorLeft + visibleWidth / 2}px`);
      layer.style.setProperty("--mind-visible-width", `${visibleWidth}px`);
      if (posture) {
        const frame = visibleFrame(l.width, l.height, next);
        layer.style.setProperty("--mind-camera-x", `${Math.round(frame.cx * 10) / 10}px`);
        layer.style.setProperty("--mind-camera-y", `${Math.round(frame.cy * 10) / 10}px`);
      }
      const live = liveInset.current;
      if (
        live.left === next.left &&
        live.top === next.top &&
        live.right === next.right &&
        live.bottom === next.bottom &&
        live.band?.axis === next.band?.axis &&
        live.band?.a === next.band?.a &&
        live.fit?.w === next.fit?.w &&
        live.fit?.h === next.fit?.h &&
        layer.style.getPropertyValue("--mind-inset-right") === `${chromeRight}px`
      )
        return;
      live.left = next.left;
      live.top = next.top;
      live.right = next.right;
      live.bottom = next.bottom;
      live.band = next.band;
      live.fit = next.fit;
      layer.style.setProperty("--mind-inset-left", `${next.left}px`);
      layer.style.setProperty("--mind-inset-top", `${next.top}px`);
      layer.style.setProperty("--mind-inset-right", `${chromeRight}px`);
      if (reserveBar) layer.style.setProperty("--mind-inset-bottom", `${next.bottom}px`);
      else layer.style.removeProperty("--mind-inset-bottom");
      if (firstMeasure) {
        firstMeasure = false;
        commitInset((revision) => revision + 1);
        return;
      }
      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        settleTimer = null;
        commitInset((revision) => revision + 1);
      }, 80);
    };
    const motionMeasure = (now: number) => {
      motionFrame = 0;
      measure();
      if (now < motionUntil) motionFrame = requestAnimationFrame(motionMeasure);
    };
    const wakeMotion = () => {
      motionUntil = performance.now() + 120;
      if (!motionFrame) motionFrame = requestAnimationFrame(motionMeasure);
    };
    measureRef.current = measure;
    measure();
    const ro = new ResizeObserver(() => {
      measure();
      wakeMotion();
    });
    ro.observe(anchor);
    ro.observe(layer);
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    return () => {
      window.visualViewport?.removeEventListener("resize", measure);
      measureRef.current = null;
      ro.disconnect();
      if (motionFrame) cancelAnimationFrame(motionFrame);
      if (settleTimer) clearTimeout(settleTimer);
      window.removeEventListener("resize", measure);
    };
  }, []);
  const leaveForDraft = useCallback(() => router.push("/write"), [router]);
  const mindPage = useMemo(
    () => (
      <TabPage title="Mind" bleed hideHeader>
        <div ref={anchorRef} data-mind-content-anchor className="relative min-h-0 flex-1">
          <div
            ref={layerRef}
            data-inspect-floor
            className="fixed inset-0 z-0"
            style={{ bottom: "var(--inspect-h, 0px)" }}
          >
            <MindSpace
              variant="tab"
              inset={liveInset.current}
              onPreview={previewNote}
              drawerEditing={drawerOpen}
              drawerNoteId={drawerNoteId}
              onOpen={leaveForDraft}
            />
          </div>
        </div>
      </TabPage>
    ),
    [drawerNoteId, drawerOpen, insetRevision, leaveForDraft, previewNote],
  );
  return (
    <NoteDrawer
      note={drawerNote}
      onClose={() => setDrawerNoteId(null)}
      onOpenInEditor={openInEditor}
      onOpenNote={previewNote}
      mode="editor"
      hook="data-mind-tab-preview"
      widthKey="om-mind-tab-preview-w"
      contentFloor={320}
    >
      {() => mindPage}
    </NoteDrawer>
  );
}
