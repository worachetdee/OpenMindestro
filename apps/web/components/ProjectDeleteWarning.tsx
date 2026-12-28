"use client";
import { createPortal } from "react-dom";
import { useRef } from "react";
import { useDialog } from "@/lib/useDialog";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/Button";
import { NOTES } from "@/locales/notes";
export function ProjectDeleteWarning({
  folder,
  count,
  onConfirm,
  onCancel,
}: {
  folder: string;
  count: number;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const t = useT(NOTES);
  const dialog = useRef<HTMLDivElement>(null);
  useDialog(dialog, onCancel);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      data-project-delete-warn
      className="motion-fade fixed inset-0 z-dialog flex items-center justify-center scrim p-4"
      onMouseDown={onCancel}
    >
      <div
        role="alertdialog"
        ref={dialog}
        tabIndex={-1}
        aria-modal="true"
        aria-label={t("deleteProjectAsk", { name: folder })}
        onMouseDown={(e) => e.stopPropagation()}
        className="motion-pop flex w-full max-w-sm flex-col rounded-corner border border-line-strong bg-surface p-5"
      >
        <p className="font-display text-base font-bold text-ink">
          {t("deleteProjectAsk", { name: folder })}
        </p>
        <p className="mt-2 text-xs leading-relaxed text-ink-2">
          {count === 1 ? t("deleteProjectFateOne") : t("deleteProjectFate", { n: count })}
        </p>
        <div className="mt-4 flex items-center justify-end gap-2 border-t border-line pt-3">
          <Button size="small" variant="secondary" data-project-delete-cancel onClick={onCancel}>
            {t("cancel")}
          </Button>
          <Button size="small" variant="danger" data-project-delete-confirm onClick={onConfirm}>
            {t("deleteProject")}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
