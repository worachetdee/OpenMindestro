"use client";
import { useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useDialog } from "@/lib/useDialog";
import { useT } from "@/lib/i18n";
import { DUO } from "@/locales/duo";
import { CHROME } from "@/locales/chrome";
import { PixelIcon } from "../PixelIcon";
export function MobileSheet({
  name,
  title,
  children,
  onClose,
  onBack,
}: {
  name: "more" | "library" | "new" | "notifications";
  title: string;
  children: ReactNode;
  onClose: () => void;
  onBack?: () => void;
}) {
  const t = useT(CHROME),
    d = useT(DUO);
  const heading = useId();
  const ref = useRef<HTMLElement>(null);
  useDialog(ref, onBack ?? onClose);
  return createPortal(
    <div
      data-mobile-overlay
      className="fixed inset-0 z-dialog flex items-end justify-center scrim"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        data-mobile-sheet={name}
        ref={ref}
        aria-labelledby={heading}
        aria-modal="true"
        role="dialog"
        tabIndex={-1}
        className="flex min-h-0 w-full max-w-md flex-col overflow-hidden rounded-corner border border-line-strong bg-surface text-ink outline-none"
      >
        <header className="flex shrink-0 items-center gap-2 border-b border-line px-2 py-1">
          {onBack && (
            <button
              type="button"
              data-mobile-return
              className="grid size-11 place-items-center"
              onClick={onBack}
              aria-label={d("back")}
            >
              <PixelIcon name="chevronLeft" size={18} />
            </button>
          )}
          <h2 className="min-w-0 flex-1 px-2 text-base font-semibold" id={heading}>
            {title}
          </h2>
          <button
            type="button"
            data-mobile-close
            className="grid size-11 place-items-center rounded-corner text-ink-2 active:bg-spot"
            onClick={onClose}
            aria-label={t("closeMenu")}
          >
            <PixelIcon name="close" size={18} />
          </button>
        </header>
        <div
          data-mobile-sheet-content
          className="flex min-h-0 flex-col overflow-y-auto overscroll-contain p-2"
        >
          {children}
        </div>
      </section>
    </div>,
    document.body,
  );
}
