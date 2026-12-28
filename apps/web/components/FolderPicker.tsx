"use client";
import { isComposingKey } from "@/lib/keyboard";
import { useEffect, useState } from "react";
import { Popout } from "./ui/Popout";
import { BeltMenu, BeltMenuRow } from "./ui/BeltControl";
import { FORM_CONTROL } from "./ui/FormField";
import type { PopupTarget } from "@/lib/popupgeometry";
import { listFolders, newFolderName, setFolder } from "@/lib/corpus";
import { useCorpus } from "@/lib/store";
import { useT } from "@/lib/i18n";
import { MENU } from "@/lib/ui";
import { EDITOR } from "@/locales/editor";
import { NOTES } from "@/locales/notes";
export function FolderPicker({
  anchor,
  noteId,
  currentFolder,
  onClose,
  width = "w-56",
}: {
  anchor: PopupTarget;
  noteId: string;
  currentFolder: string | null;
  onClose: () => void;
  width?: string;
}) {
  const te = useT(EDITOR);
  const t = useT(NOTES);
  const { refresh, reportError, reportReadError } = useCorpus();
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
  const fileInto = (folder: string | null) => {
    onClose();
    void setFolder(noteId, folder)
      .then(() => refresh())
      .catch((err) => reportError("write", err));
  };
  return (
    <Popout
      anchor={anchor}
      align="left"
      width={width}
      onClose={onClose}
      hook={{ "data-folder-pick": "" }}
      focusChoices={!creating}
    >
      <BeltMenu>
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
                setInvalid(false);
                setCreating(false);
              }
            }}
            placeholder={te("folderInputPlaceholder")}
            className={FORM_CONTROL}
          />
        ) : (
          <>
            {currentFolder && (
              <BeltMenuRow type="button" data-folder-clear onClick={() => fileInto(null)} muted>
                {te("noFolder")}
              </BeltMenuRow>
            )}
            {folders.map((f) => (
              <BeltMenuRow
                key={f.folder}
                type="button"
                data-folder-option={f.folder}
                selected={f.folder === currentFolder}
                onClick={() => {
                  if (f.folder !== currentFolder) fileInto(f.folder);
                  else onClose();
                }}
              >
                <span className="min-w-0 flex-1 truncate">{f.folder}</span>
                <span className="shrink-0 text-ink-2">{f.count}</span>
              </BeltMenuRow>
            ))}
            {(currentFolder || folders.length > 0) && <div className={MENU.separator} />}
            <BeltMenuRow type="button" data-folder-new onClick={() => setCreating(true)} muted>
              + {te("newFolder")}
            </BeltMenuRow>
          </>
        )}
      </BeltMenu>
    </Popout>
  );
}
