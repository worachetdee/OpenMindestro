"use client";
import { useState } from "react";
import { useRouter } from "@/lib/router";
import { PixelIcon } from "@/components/PixelIcon";
import { ProjectBirth } from "@/components/ProjectBirth";
import { Popout } from "@/components/ui/Popout";
import { useLang, useT } from "@/lib/i18n";
import { createTypedTemplateNote, type TypedNoteKind } from "@/lib/newnote";
import { useCorpus } from "@/lib/store";
import { BTN, MENU } from "@/lib/ui";
import { EV } from "@/lib/events";
import { MobileSheet } from "./ui/MobileSheet";
import { DUO } from "@/locales/duo";
import { setFolder } from "@/lib/corpus";
import { CHROME, NAV } from "@/locales/chrome";
export type NavRowActionAnchor = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};
export function NavRowNewMenu({
  anchor,
  onClose,
  onChoose,
  compact = false,
  folder = null,
}: {
  anchor: NavRowActionAnchor | null;
  compact?: boolean;
  folder?: string | null;
  onClose: () => void;
  onChoose?: () => void;
}) {
  const router = useRouter();
  const lang = useLang();
  const tc = useT(CHROME),
    d = useT(DUO),
    t = useT(NAV);
  const [failed, setFailed] = useState(false);
  const [creating, setCreating] = useState(false);
  const { startDraft, open, refresh } = useCorpus();
  const [projectBirthOpen, setProjectBirthOpen] = useState(false);
  const choose = () => {
    setFailed(false);
    onClose();
    onChoose?.();
  };
  const createNoteKind = async (kind: "note" | TypedNoteKind) => {
    if (creating) return;
    if (kind === "note") {
      choose();
      startDraft(folder);
      router.push("/write");
      return;
    }
    setCreating(true);
    setFailed(false);
    try {
      const id = await createTypedTemplateNote(kind, lang);
      if (folder) await setFolder(id, folder);
      await refresh();
      open(id);
      choose();
      router.push("/write");
    } catch (error) {
      setFailed(true);
      console.error("[new-note-menu] creation failed", error);
    } finally {
      setCreating(false);
    }
  };
  const actions = (
    <div className={MENU.group} inert={creating} aria-busy={creating}>
      {folder && (
        <p data-mobile-project className="truncate px-3 py-2 text-xs text-ink-2">
          {d("createHere", { project: folder })}
        </p>
      )}
      {failed && (
        <p role="alert" className="px-3 py-2 text-xs text-flag">
          {d("newFailed")}
        </p>
      )}
      <button
        type="button"
        data-notes-new-note
        onClick={() => void createNoteKind("note")}
        className={`${BTN.actionRow} flex items-center gap-2 text-ink`}
      >
        <PixelIcon name="file" size={13} />
        {tc("newNote")}
      </button>
      <button
        type="button"
        data-notes-new-task
        onClick={() => void createNoteKind("task")}
        className={`${BTN.actionRow} flex items-center gap-2 text-ink`}
      >
        <PixelIcon name="task" size={13} />
        {tc("newTask")}
      </button>
      <button
        type="button"
        data-notes-new-goal
        onClick={() => void createNoteKind("goal")}
        className={`${BTN.actionRow} flex items-center gap-2 text-ink`}
      >
        <PixelIcon name="goal" size={13} />
        {tc("newGoal")}
      </button>
      <div aria-hidden data-notes-new-separator="project" className={MENU.separator} />
      <button
        type="button"
        data-notes-new-project
        onClick={() => {
          choose();
          setProjectBirthOpen(true);
        }}
        className={`${BTN.actionRow} flex items-center gap-2 text-ink`}
      >
        <PixelIcon name="project" size={13} />
        {tc("newProject")}
      </button>
      <div aria-hidden data-notes-new-separator="import" className={MENU.separator} />
      <button
        type="button"
        data-notes-new-import
        onClick={() => {
          choose();
          window.dispatchEvent(new Event(EV.quickImport));
        }}
        className={`${BTN.actionRow} flex items-center gap-2 text-ink`}
      >
        <PixelIcon name="download" size={13} />
        {tc("newImport")}
      </button>
    </div>
  );
  const close = () => {
    if (!creating) {
      setFailed(false);
      onClose();
    }
  };
  return (
    <>
      {anchor &&
        (compact ? (
          <MobileSheet name="new" title={t("write")} onClose={close}>
            <div data-notes-new-menu>{actions}</div>
          </MobileSheet>
        ) : (
          <Popout
            anchor={anchor}
            align="left"
            width="w-44"
            onClose={close}
            hook={{ "data-notes-new-menu": "" }}
          >
            {actions}
          </Popout>
        ))}

      {projectBirthOpen && (
        <ProjectBirth
          onBorn={() => {
            setProjectBirthOpen(false);
            void refresh().then(() => router.push("/notes"));
          }}
          onCancel={() => setProjectBirthOpen(false)}
        />
      )}
    </>
  );
}
