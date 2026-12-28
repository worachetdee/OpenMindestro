"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePopupPosition } from "@/lib/usePopupPosition";
import {
  registerOverlay,
  topModal,
  topOverlay,
  unregisterOverlay,
  type OverlayLayer,
} from "@/lib/overlaystack";
import { createPortal } from "react-dom";
import type { CorpusNote } from "@/lib/corpus";
import { useQuickTaskStatus } from "@/lib/useTaskBoard";
import { useCorpus } from "@/lib/store";
import { useT } from "@/lib/i18n";
import { BTN, MENU } from "@/lib/ui";
import { EDITOR } from "@/locales/editor";
import { LAYER, ABOVE_MODAL } from "@/lib/layers";
export function useNoteMenu(
  onOpen: (id: string) => void,
  opts: {
    pinnedIds?: string[];
    onTogglePin?: (id: string) => void;
    onMove?: (note: CorpusNote) => void;
  } = {},
) {
  const { setType, trash } = useCorpus();
  const setStatus = useQuickTaskStatus();
  const te = useT(EDITOR);
  return (note: CorpusNote): ContextMenuItem[] => {
    const isTask = note.kind === "task";
    const isDone = note.task_status === "done";
    const items: ContextMenuItem[] = [
      { key: "open", label: te("open"), onSelect: () => onOpen(note.id) },
    ];
    if (opts.pinnedIds && opts.onTogglePin) {
      const pinned = opts.pinnedIds.includes(note.id);
      items.push({
        key: "pin",
        label: te(pinned ? "unpinRow" : "pinRow"),
        onSelect: () => opts.onTogglePin?.(note.id),
      });
    }
    if (opts.onMove) {
      items.push({
        key: "move",
        label: te("moveRow"),
        onSelect: () => opts.onMove?.(note),
      });
    }
    if (!isTask)
      items.push({
        key: "make-task",
        label: te("makeTask"),
        onSelect: () => void setType(note.id, "task"),
      });
    if (isTask && !isDone)
      items.push({
        key: "done",
        label: te("markDone"),
        onSelect: () => void setStatus(note, "done"),
      });
    if (isTask && isDone)
      items.push({
        key: "reopen",
        label: te("reopen"),
        onSelect: () => void setStatus(note, "open"),
      });
    if (isTask)
      items.push({
        key: "backToNote",
        label: te("backToNote"),
        onSelect: () => void setType(note.id, "note"),
      });
    items.push({ separator: true });
    items.push({
      key: "trash",
      label: te("trashVerb"),
      danger: true,
      armedLabel: te("confirmTrash"),
      onSelect: () => void trash(note.id),
    });
    return items;
  };
}
export type ContextMenuItem =
  | {
      key: string;
      label: string;
      danger?: boolean;
      armedLabel?: string;
      onSelect: () => void;
    }
  | {
      separator: true;
    };
export function ContextMenu({
  x,
  y,
  items,
  onClose,
}: {
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
}) {
  const te2 = useT(EDITOR);
  const ref = useRef<HTMLDivElement>(null);
  const pos = usePopupPosition(ref, { left: x, right: x, top: y, bottom: y }, "left", "bottom", 0);
  const positioned = pos !== null;
  const [level] = useState(() => Math.max(LAYER.panel, (topModal()?.level ?? 0) + ABOVE_MODAL));
  const layerRef = useRef<OverlayLayer | null>(null);
  const openingOffsets = useRef(
    new Map<
      Element,
      {
        left: number;
        top: number;
      }
    >(),
  );
  const [hi, setHi] = useState(-1);
  const [armedKey, setArmedKey] = useState<string | null>(null);
  const armTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rows = items.filter(
    (
      item,
    ): item is Exclude<
      ContextMenuItem,
      {
        separator: true;
      }
    > => !("separator" in item),
  );
  useEffect(() => {
    if (!positioned) return;
    const panel = ref.current;
    if (!panel) return;
    const layer = registerOverlay(panel, level);
    layerRef.current = layer;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const offsets = openingOffsets.current;
    for (let node = previous; node; node = node.parentElement) {
      offsets.set(node, { left: node.scrollLeft, top: node.scrollTop });
    }
    panel.focus({ preventScroll: true });
    return () => {
      offsets.clear();
      unregisterOverlay(layer);
      layerRef.current = null;
      if (
        previous?.isConnected &&
        (panel?.contains(document.activeElement) || document.activeElement === document.body)
      )
        previous.focus({ preventScroll: true });
    };
  }, [positioned, level]);
  useEffect(() => {
    if (hi < 0) return;
    const row = ref.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')[hi];
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: "nearest" });
  }, [hi]);
  const select = useCallback(
    (
      item: Exclude<
        ContextMenuItem,
        {
          separator: true;
        }
      >,
    ) => {
      if (item.danger && armedKey !== item.key) {
        if (armTimer.current) clearTimeout(armTimer.current);
        setArmedKey(item.key);
        armTimer.current = setTimeout(() => setArmedKey(null), 4000);
        return;
      }
      if (armTimer.current) clearTimeout(armTimer.current);
      onClose();
      item.onSelect();
    },
    [armedKey, onClose],
  );
  useEffect(() => {
    return () => {
      if (armTimer.current) clearTimeout(armTimer.current);
    };
  }, []);
  useEffect(() => {
    const onDown = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (topOverlay() !== layerRef.current) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        event.stopPropagation();
        const step = event.key === "ArrowDown" ? 1 : -1;
        setHi((current) => {
          if (rows.length === 0) return -1;
          if (current < 0) return step === 1 ? 0 : rows.length - 1;
          return (current + step + rows.length) % rows.length;
        });
        return;
      }
      if (event.key === "Home" || event.key === "End") {
        event.preventDefault();
        event.stopPropagation();
        setHi(event.key === "Home" ? 0 : rows.length - 1);
        return;
      }
      if (event.key === "Tab") {
        onClose();
        return;
      }
      if (event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        const row = rows[hi];
        if (row) select(row);
      }
    };
    const close = (event: Event) => {
      if (event.target instanceof Node && ref.current?.contains(event.target)) return;
      const target = event.target === document ? document.scrollingElement : event.target;
      if (target instanceof Element) {
        const offset = openingOffsets.current.get(target);
        if (offset && offset.left === target.scrollLeft && offset.top === target.scrollTop) return;
      }
      onClose();
    };
    window.addEventListener("mousedown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("mousedown", onDown, true);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", close, true);
    };
  }, [onClose, rows, hi, select]);
  if (typeof document === "undefined") return null;
  let rowIndex = -1;
  return createPortal(
    <div
      ref={ref}
      role="menu"
      tabIndex={-1}
      data-context-menu
      onContextMenu={(event) => event.preventDefault()}
      className="motion-pop fixed z-panel flex min-w-40 flex-col gap-0.5 overflow-x-hidden overflow-y-auto overscroll-contain rounded-corner border border-line-strong bg-surface p-1 text-xs leading-4 outline-none"
      style={
        pos
          ? { left: pos.left, top: pos.top, zIndex: level }
          : { left: x, top: y, visibility: "hidden", zIndex: level }
      }
    >
      {items.map((item, i) => {
        if ("separator" in item) {
          return <div key={`sep-${i}`} data-context-menu-separator className={MENU.separator} />;
        }
        rowIndex += 1;
        const idx = rowIndex;
        const armed = armedKey === item.key;
        return (
          <button
            key={item.key}
            type="button"
            role="menuitem"
            tabIndex={hi === idx ? 0 : -1}
            data-menu-item={item.key}
            onMouseEnter={() => setHi(idx)}
            onClick={() => select(item)}
            className={`${BTN.actionRow} shrink-0 [overflow-wrap:anywhere] ${hi === idx ? "bg-spot" : ""} ${armed ? "text-flag" : "text-ink"}`}
          >
            {armed ? (item.armedLabel ?? te2("confirm")) : item.label}
          </button>
        );
      })}
    </div>,
    document.body,
  );
}
