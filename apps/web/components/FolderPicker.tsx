"use client";
import { isComposingKey } from "@/lib/keyboard";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { listFolders, newFolderName, setFolder } from "@/lib/corpus";
import { useCorpus } from "@/lib/store";
import { useT } from "@/lib/i18n";
import { BTN, MENU } from "@/lib/ui";
import { EDITOR } from "@/locales/editor";
import { NOTES } from "@/locales/notes";
export function FolderPicker({
  x,
  y,
  noteId,
  currentFolder,
  onClose,
  width = "w-56",
}: {
  x: number;
  y: number;
  noteId: string;
  currentFolder: string | null;
  onClose: () => void;
  width?: string;
}) {
  const te = useT(EDITOR);
  const t = useT(NOTES);
  const { refresh, reportError, reportReadError } = useCorpus();
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{
    left: number;
    top: number;
  } | null>(null);
  const [folders, setFolders] = useState<
    {
      folder: string;
      count: number;
    }[]
  >([]);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState("");
  const [invalid, setInvalid] = useState(false);
  useEffect(() => {
    void listFolders().then(setFolders).catch(reportReadError);
  }, [reportReadError]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setPos({
      left: Math.max(8, Math.min(x, window.innerWidth - rect.width - 8)),
      top: Math.max(8, Math.min(y, window.innerHeight - rect.height - 8)),
    });
  }, [x, y, folders.length, creating, invalid]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isComposingKey(event)) return;
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  const fileInto = (folder: string | null) => {
    onClose();
    void setFolder(noteId, folder)
      .then(() => refresh())
      .catch((err) => reportError("write", err));
  };
  if (typeof document === "undefined") return null;
  return createPortal(
    <>
      <div className="fixed inset-0 z-picker-scrim" onMouseDown={onClose} />
      <div
        ref={ref}
        data-folder-pick
        role="menu"
        className={`motion-pop fixed z-picker ${width} rounded-corner border border-line-strong bg-surface text-xs ${MENU.group}`}
        style={pos ? { left: pos.left, top: pos.top } : { left: x, top: y, visibility: "hidden" }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {invalid && (
          <p role="alert" className="mb-1 text-flag">
            {t("invalidProjectName")}
          </p>
        )}
        {creating ? (
          <input
            type="text"
            autoFocus
            data-folder-new-input
            aria-label={t("projectName")}
            aria-invalid={invalid}
            value={draft}
            onChange={(e) => {
              setInvalid(false);
              setDraft(e.target.value);
            }}
            onKeyDown={(e) => {
              if (isComposingKey(e.nativeEvent)) return;
              if (e.key === "Enter") {
                e.preventDefault();
                const name = newFolderName(draft);
                if (name) fileInto(name);
                else setInvalid(true);
              } else if (e.key === "Escape") {
                e.stopPropagation();
                setCreating(false);
              }
            }}
            placeholder={te("folderInputPlaceholder")}
            className="w-full border border-line-strong bg-bg px-2 py-1 text-xs text-ink outline-none placeholder:text-ink-2 focus:border-ink"
          />
        ) : (
          <>
            {currentFolder && (
              <button
                type="button"
                data-folder-clear
                onClick={() => fileInto(null)}
                className={`${BTN.actionRow} flex min-h-7 items-center gap-2 text-ink-2 hover:text-ink`}
              >
                {te("noFolder")}
              </button>
            )}
            {folders.map((f) => (
              <button
                key={f.folder}
                type="button"
                data-folder-option={f.folder}
                aria-pressed={f.folder === currentFolder}
                onClick={() => {
                  if (f.folder !== currentFolder) fileInto(f.folder);
                  else onClose();
                }}
                className={`${BTN.actionRow} flex min-h-7 items-center gap-2 ${f.folder === currentFolder ? "bg-spot text-ink" : "text-ink"}`}
              >
                <span className="min-w-0 flex-1 truncate">{f.folder}</span>
                <span className="shrink-0 text-ink-2">{f.count}</span>
              </button>
            ))}
            <div className={MENU.separator} />
            <button
              type="button"
              data-folder-new
              onClick={() => setCreating(true)}
              className={`${BTN.actionRow} flex min-h-7 items-center gap-2 text-ink-2 hover:text-ink`}
            >
              + {te("newFolder")}
            </button>
          </>
        )}
      </div>
    </>,
    document.body,
  );
}
