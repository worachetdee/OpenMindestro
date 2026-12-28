"use client";
import { useRef } from "react";
import { usePopupPosition } from "@/lib/usePopupPosition";
import { usePopoverDismiss } from "@/lib/usePopoverDismiss";
import { createPortal } from "react-dom";
import type { CSSProperties, ReactNode } from "react";
export function Popout({
  anchor,
  align = "right",
  side = "bottom",
  width = "w-56",
  onClose,
  onEscape,
  children,
  hook,
  panelStyle,
  nested = false,
}: {
  anchor: {
    left: number;
    right: number;
    bottom: number;
    top?: number;
  };
  align?: "left" | "right";
  side?: "bottom" | "top";
  width?: string;
  onClose: () => void;
  onEscape?: () => void;
  children: ReactNode;
  hook?: Record<string, string>;
  panelStyle?: CSSProperties;
  nested?: boolean;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const pos = usePopupPosition(panelRef, anchor, align, side);
  const level = usePopoverDismiss(panelRef, onEscape ?? onClose, nested);
  if (typeof document === "undefined") return null;
  return createPortal(
    <>
      <div
        className={`fixed inset-0 ${nested ? "z-nested-scrim" : "z-scrim"}`}
        style={{ zIndex: level - (nested ? 5 : 10) }}
        onClick={onClose}
      />
      <div
        {...hook}
        ref={panelRef}
        data-popout
        className={`motion-pop fixed ${nested ? "z-nested" : "z-panel"} ${width} overflow-x-hidden overflow-y-auto overscroll-contain rounded-corner border border-line-strong bg-surface text-xs leading-4`}
        style={
          pos
            ? { ...panelStyle, left: pos.left, top: pos.top, zIndex: level }
            : {
                ...panelStyle,
                zIndex: level,
                top: anchor.bottom,
                left: anchor.left,
                visibility: "hidden",
              }
        }
      >
        {children}
      </div>
    </>,
    document.body,
  );
}
