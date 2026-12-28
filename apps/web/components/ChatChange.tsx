"use client";
import { useRef, useState } from "react";
import { useT, useLang, HTML_LANG } from "@/lib/i18n";
import { LOCAL } from "@/locales/local";
import { WORK } from "@/locales/assistant-work";
import { CHAT } from "@/locales/chat";
import { resolveChange, type Change } from "@/lib/assistant";
import { useCorpus } from "@/lib/store";
import { useTaskBoard } from "@/lib/useTaskBoard";
import { Button } from "./ui/Button";
import { dueClock } from "@/lib/task-deadline";

export function ChatChange({
  change: c,
  after,
  visit,
}: {
  change: Change;
  after: () => Promise<void>;
  visit: (id: string) => void;
}) {
  const [busy, setBusy] = useState(false),
    [stale, setStale] = useState(false);
  const lock = useRef(false);
  const { refresh, notes } = useCorpus();
  const { board } = useTaskBoard();
  const t = useT(CHAT),
    l = useT(LOCAL),
    w = useT(WORK),
    lang = useLang();
  const resolve = async (next: "dismissed" | "applied" | "undone") => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await resolveChange(c, next);
      await Promise.all([after(), refresh()]);
      setStale(false);
    } catch {
      setStale(true);
      await after().catch(() => {});
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const date = (n: number | null) =>
    n === null
      ? "—"
      : new Date(n).toLocaleString(HTML_LANG[lang], {
          dateStyle: "medium",
          timeStyle: dueClock(n) === null ? undefined : "short",
        });
  const stage = board?.columns.find((col) => col.id === c.original_stage)?.title;
  const title = notes.find((n) => n.id === c.note_id)?.title;
  return (
    <section
      data-work-review={c.status}
      className="my-2 rounded-corner border border-line bg-surface p-3 text-sm"
    >
      <div className="mb-1 text-xs text-ink-2">
        {c.status === "dismissed" ? t("dismissed") : w(c.status)}
      </div>
      <button
        className="block break-words text-left font-bold hover:underline"
        disabled={title === undefined}
        onClick={() => visit(c.note_id)}
      >
        {c.subject}
      </button>
      <div className="mt-1 break-words">
        {c.action === "complete"
          ? [stage, t("complete")].filter(Boolean).join(" → ")
          : t("reschedule") + " · " + date(c.before_value) + " → " + date(c.after_value)}
      </div>
      {c.status === "pending" && (
        <div className="mt-2 flex flex-wrap gap-2">
          <Button
            size="small"
            data-change-approve
            variant="primary"
            disabled={busy || stale}
            onClick={() => void resolve("applied")}
          >
            {l("approve")}
          </Button>
          <Button
            size="small"
            data-change-dismiss
            disabled={busy}
            onClick={() => void resolve("dismissed")}
          >
            {l("dismiss")}
          </Button>
        </div>
      )}
      {c.status === "applied" && (
        <Button
          size="small"
          className="mt-2"
          data-change-undo
          disabled={busy || stale}
          onClick={() => void resolve("undone")}
        >
          {l("undo")}
        </Button>
      )}
      {stale && (
        <p role="alert" className="mt-2 text-xs">
          {t("stale")}
        </p>
      )}
    </section>
  );
}
