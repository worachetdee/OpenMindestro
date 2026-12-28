"use client";
import { viewSettings } from "@/lib/view-settings";

import { isComposingKey } from "@/lib/keyboard";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n";
import { topOverlay } from "@/lib/overlaystack";
import { useCorpus } from "@/lib/store";
import { createLocalNote } from "@/lib/local-write";
import { EV } from "@/lib/events";
import { SHELL } from "@/locales/shell";
import { useDialog } from "@/lib/useDialog";
export function QuickAdd() {
  const t = useT(SHELL);
  const { refresh } = useCorpus();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [folder, setFolder] = useState<string | null>(null);
  const [kind, setKind] = useState<"task" | "goal">("task");
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        topOverlay() ||
        viewSettings.getItem("om-shortcuts") === "off" ||
        isComposingKey(event)
      )
        return;
      if (!(event.metaKey || event.ctrlKey) || !event.shiftKey) return;
      const key = event.key.toLowerCase();
      if (key !== "k" && key !== "n") return;
      event.preventDefault();
      setKind("task");
      setFolder(null);
      setOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    const openAs = (nextKind: "task" | "goal") => (event: Event) => {
      const detail = (
        event as CustomEvent<{
          folder?: string | null;
        }>
      ).detail;
      setKind(nextKind);
      setFolder(detail?.folder ?? null);
      setOpen(true);
    };
    const onTask = openAs("task");
    const onGoal = openAs("goal");
    window.addEventListener(EV.quickTask, onTask);
    window.addEventListener(EV.quickGoal, onGoal);
    return () => {
      window.removeEventListener(EV.quickTask, onTask);
      window.removeEventListener(EV.quickGoal, onGoal);
    };
  }, []);
  const close = () => {
    setOpen(false);
    setTitle("");
    setFolder(null);
  };
  useDialog(panelRef, close, { enabled: open, dismissible: !busy });
  const submit = async () => {
    const name = title.trim();
    if (!name || busy) return;
    setBusy(true);
    try {
      await createLocalNote(name, "", kind, folder);
      await refresh();
      close();
    } finally {
      setBusy(false);
    }
  };
  if (!open) return null;
  return (
    <div
      data-quick-add-overlay
      className="motion-fade fixed inset-0 z-dialog flex items-start justify-center scrim pt-[20vh]"
      onMouseDown={() => {
        if (!busy) close();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={t(kind === "goal" ? "newGoal" : "newTask")}
        tabIndex={-1}
        className="motion-pop w-full max-w-md rounded-corner border border-line-strong bg-surface p-4 outline-none"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <input
          data-dialog-initial-focus
          data-quickadd
          data-quickadd-kind={kind}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          onKeyDown={(event) => {
            if (isComposingKey(event.nativeEvent)) return;
            if (event.key === "Enter") {
              event.preventDefault();
              void submit();
            }
          }}
          placeholder={t(kind === "goal" ? "newGoal" : "newTask")}
          className="w-full bg-transparent text-lg text-ink outline-none placeholder:text-ink-2"
        />
        <div className="mt-3 flex items-center justify-end text-xs text-ink-2">
          <span>{t("quickAddHint")}</span>
        </div>
      </div>
    </div>
  );
}
