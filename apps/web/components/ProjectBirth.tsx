"use client";
import { isComposingKey } from "@/lib/keyboard";
import { useRef, useState } from "react";
import { useDialog } from "@/lib/useDialog";
import { TextField } from "@/components/ui/FormField";
import { createPortal } from "react-dom";
import { declareFolder, newFolderName } from "@/lib/corpus";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/Button";
import { NOTES } from "@/locales/notes";
export function ProjectBirth({
  onBorn,
  onCancel,
}: {
  onBorn: (name: string) => void;
  onCancel: () => void;
}) {
  const t = useT(NOTES);
  const [name, setName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  useDialog(dialog, onCancel);
  const birth = () => {
    if (!newFolderName(name)) return setErr(t("invalidProjectName"));
    declareFolder(name)
      .then((clean) => onBorn(clean))
      .catch((e) => setErr(e instanceof Error ? e.message : String(e)));
  };
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      data-new-project-panel
      className="motion-fade fixed inset-0 z-dialog flex items-center justify-center scrim p-4"
      onMouseDown={onCancel}
    >
      <div
        ref={dialog}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={t("newProject")}
        onMouseDown={(e) => e.stopPropagation()}
        className="motion-pop flex w-full max-w-sm flex-col rounded-corner border border-line-strong bg-surface p-5"
      >
        <p className="font-display text-base font-bold text-ink">{t("newProject")}</p>
        <TextField
          label={t("projectName")}
          hint={t("newProjectHint")}
          error={err}
          type="text"
          autoFocus
          data-new-project-input
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setErr(null);
          }}
          onKeyDown={(event) => {
            if (isComposingKey(event.nativeEvent)) return;
            if (event.key === "Enter") {
              event.preventDefault();
              birth();
            }
          }}
          placeholder={t("projectName")}
          className="mt-3"
        />
        <div className="mt-4 flex items-center justify-end gap-2 border-t border-line pt-3">
          <Button size="small" variant="secondary" data-new-project-cancel onClick={onCancel}>
            {t("cancel")}
          </Button>
          <Button
            size="small"
            variant="primary"
            data-new-project-go
            disabled={!name.trim()}
            onClick={birth}
          >
            {t("projectCreate")}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
