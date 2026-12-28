"use client";
import { useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";
import { useDialog } from "@/lib/useDialog";
import { useModalTransition } from "@/lib/useModalTransition";
import { LAYER } from "@/lib/layers";
export function Dialog({
  title,
  closeLabel,
  onClose,
  children,
  footer,
  busy = false,
  level = LAYER.dialog,
  width = "medium",
}: {
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  busy?: boolean;
  level?: number;
  width?: "small" | "medium" | "large";
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { active, requestClose } = useModalTransition(onClose);
  useDialog(ref, requestClose, { level, dismissible: !busy });
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      data-dialog-shell
      className={`scrim fixed inset-0 flex items-center justify-center p-4 transition-opacity duration-200 motion-reduce:transition-none ${active ? "opacity-100" : "opacity-0"}`}
      style={{ zIndex: level }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) requestClose();
      }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={`flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden rounded-corner border border-line-strong bg-surface text-ink outline-none transition-transform duration-200 motion-reduce:transition-none ${width === "small" ? "max-w-sm" : width === "large" ? "max-w-3xl" : "max-w-lg"} ${active ? "translate-y-0 scale-100" : "translate-y-2 scale-[0.98]"}`}
      >
        <header className="flex shrink-0 items-center gap-3 border-b border-line px-4 py-2.5">
          <h2 className="min-w-0 flex-1 font-display text-sm font-bold leading-5">{title}</h2>
          <Button
            size="small"
            variant="quiet"
            icon="close"
            iconOnly
            aria-label={closeLabel}
            disabled={busy}
            onClick={requestClose}
          />
        </header>
        <div className="min-h-0 overflow-y-auto overscroll-contain p-4">{children}</div>
        {footer && (
          <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line p-4">
            {footer}
          </footer>
        )}
      </div>
    </div>,
    document.body,
  );
}
