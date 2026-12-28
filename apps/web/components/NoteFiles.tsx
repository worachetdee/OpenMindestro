"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { stripMarkdown } from "@/lib/plain-text";
import { stripColLines } from "@/lib/coltype";
import { exportPaths } from "@/lib/export-paths";
import { saveToDevice } from "@/lib/device-file";
import { EV } from "@/lib/events";
import { useCorpus } from "@/lib/store";
import { useRouter } from "@/lib/router";
import { type CorpusNote } from "@/lib/corpus";
import { createLocalNote } from "@/lib/local-write";
import { downloadNote } from "@/lib/vault";
import { TEMPLATES_FOLDER } from "@/lib/templates";
import { useT } from "@/lib/i18n";
import { BTN, MENU } from "@/lib/ui";
import { EDITOR } from "@/locales/editor";
import { LOCAL } from "@/locales/local";
import { TemplateGallery } from "./TemplateGallery";
import { PixelIcon } from "./PixelIcon";
import { Popout } from "./ui/Popout";
import { useTwoStep } from "@/lib/useTwoStep";
import { Dialog } from "./ui/Dialog";
import { Button } from "./ui/Button";

export function TemplateButton({ menu, close }: { menu?: boolean; close?: () => void }) {
  const t = useT(EDITOR);
  return (
    <button
      type="button"
      data-template-open
      aria-haspopup="dialog"
      onClick={() => {
        close?.();
        window.dispatchEvent(new Event(EV.templates));
      }}
      className={
        menu
          ? BTN.actionRow + " flex items-center gap-2 text-left"
          : BTN.suggest(false) +
            " flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-1.5 text-sm"
      }
    >
      <PixelIcon name="notes" size={menu ? 12 : 14} />
      {t("template")}
    </button>
  );
}
export function TemplatePicker() {
  const [show, set] = useState(false);
  const busy = useRef(false);
  const router = useRouter();
  const { create, reportError } = useCorpus();
  useEffect(() => {
    const open = () => set(true);
    window.addEventListener(EV.templates, open);
    return () => window.removeEventListener(EV.templates, open);
  }, []);
  const use = async (body: string, task?: boolean, goal?: boolean) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await create("", body, goal ? "goal" : task ? "task" : "note");
      set(false);
      router.push("/write");
    } catch (e) {
      reportError("write", e);
    } finally {
      busy.current = false;
    }
  };
  return show ? <TemplateGallery onClose={() => set(false)} onUse={use} /> : null;
}

export function NoteFiles({
  note,
  title,
  content,
  flush,
  onHistory,
  onTrash,
}: {
  note: CorpusNote;
  title: string;
  content: () => string;
  flush: () => Promise<unknown>;
  onHistory: () => void;
  onTrash: () => Promise<void>;
}) {
  const [state, set] = useState<{ anchor: DOMRect; kind: "menu" | "download" } | "save" | null>(null);
  const more = useRef<HTMLButtonElement>(null);
  const [compact, setCompact] = useState(false);
  useLayoutEffect(() => {
    const bar = more.current?.closest("[data-toolbar]");
    if (!bar) return;
    const measure = () => setCompact(bar.clientWidth < 760);
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(bar);
    return () => resize.disconnect();
  }, []);
  const [name, setName] = useState(""),
    [failure, failed] = useState(""),
    [busy, working] = useState(false);
  const lock = useRef(false);
  const { refresh } = useCorpus();
  const t = useT(EDITOR),
    l = useT(LOCAL);
  const run = async (action: "save" | "export" | "text" | "trash") => {
    if (lock.current) return;
    lock.current = true;
    failed("");
    working(true);
    try {
      await flush();
      if (action === "save") {
        await createLocalNote(
          name.trim(),
          content(),
          note.is_goal ? "goal" : note.kind,
          TEMPLATES_FOLDER,
        );
        await refresh();
      } else if (action === "trash") await onTrash();
      else if (action === "text") {
        const blob = new Blob([stripMarkdown(stripColLines(content()))], {
          type: "text/plain;charset=utf-8",
        });
        const file = exportPaths().note(title, null).name.replace(/\.md$/, ".txt");
        await saveToDevice(blob, file);
      } else await downloadNote(note.id);
      set(null);
      if (action === "save") window.dispatchEvent(new Event(EV.templates));
    } catch (e) {
      failed(e instanceof Error ? e.message : String(e));
    } finally {
      lock.current = false;
      working(false);
    }
  };
  const remove = useTwoStep(() => void run("trash"));
  const close = () => {
    if (!lock.current) {
      remove.disarm();
      set(null);
    }
  };

  const show = (button: HTMLButtonElement, kind: "menu" | "download") => {
    set({ anchor: button.getBoundingClientRect(), kind });
    remove.disarm();
    failed("");
    setName(title);
  };
  const print = () => {
    close();
    window.print();
  };
  const history = () => {
    close();
    onHistory();
  };
  const download = (
    <>
      <button
        type="button"
        className={BTN.actionRow}
        data-download="md"
        data-download-note
        disabled={busy}
        onClick={() => void run("export")}
      >
        {content().includes("attachment://") ? l("export") : t("mdRow")}
      </button>
      <button
        type="button"
        className={BTN.actionRow}
        data-download="txt"
        disabled={busy}
        onClick={() => void run("text")}
      >
        {t("txtRow")}
      </button>
    </>
  );
  const menuOpen = !!state && state !== "save" && state.kind === "menu";
  const downloadOpen = !!state && state !== "save" && state.kind === "download";
  const control = "inline-flex h-8 items-center px-1.5 ";
  const normal = "text-ink-2 hover:bg-spot hover:text-ink";
  return (
    <>
      {!compact && (
        <>
          <span data-editor-action aria-hidden data-bar-div className="mx-1.5 h-4 w-px bg-line" />
          <button
            type="button"
            data-editor-action
            data-print-open
            title={t("printTitle")}
            aria-label={t("print")}
            className={control + normal}
            onClick={print}
          >
            <PixelIcon name="print" size={14} />
          </button>
          <button
            type="button"
            data-editor-action
            data-download-menu={downloadOpen ? "open" : "closed"}
            title={t("downloadTitle")}
            aria-label={t("download")}
            aria-expanded={downloadOpen}
            className={control + (downloadOpen ? "bg-ink text-bg" : normal)}
            onClick={(e) => show(e.currentTarget, "download")}
          >
            <PixelIcon name="download" size={14} />
          </button>
          <button
            type="button"
            data-editor-action
            data-history-open
            title={t("historyTitle")}
            aria-label={t("history")}
            className={control + normal}
            onClick={history}
          >
            <PixelIcon name="history" size={14} />
          </button>
        </>
      )}
      <button
        type="button"
        ref={more}
        data-editor-action
        data-editor-overflow={menuOpen ? "open" : "closed"}
        aria-expanded={menuOpen}
        aria-label={t("moreTitle")}
        title={t("moreTitle")}
        data-note-files
        className={control + (menuOpen ? "bg-ink text-bg" : normal)}
        onClick={(e) => show(e.currentTarget, "menu")}
      >
        <PixelIcon name="more" size={14} />
      </button>
      {state && state !== "save" && (
        <Popout anchor={state.anchor} onClose={close} hook={{ "data-editor-popout": state.kind }}>
          {downloadOpen ? (
            <div className={MENU.group}>{download}</div>
          ) : (
            <>
              {compact && (
                <div className={MENU.group}>
                  <button type="button" data-print-open className={BTN.actionRow} onClick={print}>
                    {t("printRow")}
                  </button>
                  {download}
                  <button type="button" data-history-open className={BTN.actionRow} onClick={history}>
                    {t("history")}
                  </button>
                </div>
              )}
              {compact && <div className={MENU.panelSeparator} />}
              <div className={MENU.group}>
                <button
                  type="button"
                  className={BTN.actionRow}
                  data-template-save
                  disabled={busy}
                  onClick={() => set("save")}
                >
                  {t("saveTemplate")}
                </button>
              </div>
              <div className={MENU.panelSeparator} />
              <div className={MENU.group}>
                <button
                  type="button"
                  data-note-trash
                  disabled={busy}
                  onClick={remove.fire}
                  className={BTN.actionRow + (remove.armed ? " bg-flag text-bg" : "")}
                >
                  {remove.armed ? t("confirmTrash") : t("moveTrash")}
                  {!remove.armed && (
                    <span className="block text-3xs text-ink-2">{t("recoverTrash")}</span>
                  )}
                </button>
              </div>
            </>
          )}
          {failure && (
            <p role="alert" className="px-3 py-2 text-flag">
              {failure}
            </p>
          )}
        </Popout>
      )}
      {state === "save" && (
        <Dialog
          title={t("saveTemplate")}
          width="small"
          closeLabel={l("close")}
          busy={busy}
          onClose={close}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) void run("save");
            }}
            className="grid gap-3"
          >
            <label className="grid gap-1.5 text-sm">
              {t("template")}
              <input
                data-template-title
                data-dialog-initial-focus
                autoFocus
                className="rounded-corner border border-line bg-bg p-2"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </label>
            <p className="text-xs text-ink-2">{t("tplTeach")}</p>
            <Button
              type="submit"
              variant="primary"
              busy={busy}
              disabled={!name.trim()}
              data-template-confirm
            >
              {t("saveTemplate")}
            </Button>
          </form>
          {failure && (
            <p role="alert" className="mt-2 text-sm">
              {failure}
            </p>
          )}
        </Dialog>
      )}
    </>
  );
}
