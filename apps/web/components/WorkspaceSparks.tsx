"use client";
import { useRef, useState } from "react";
import { useRouter } from "@/lib/router";
import { useCorpus } from "@/lib/store";
import { execBatch } from "@/lib/db/client";
import { blankNote, insertStatements } from "@/lib/local-write";
import type { Connection, ReviewPlan } from "@/lib/organization/plan";
import { snippet } from "@/lib/text";
import { Button } from "./ui/Button";
import { SelectControl } from "./ui/FormField";
import { PixelIcon } from "./PixelIcon";
import { useT } from "@/lib/i18n";
import { LOCAL } from "@/locales/local";

export const connectionId = ({ source, target }: Connection) => source.id + "|" + target.id;
const key = "om-spark-draft";
type Draft = { first: string; second: string; idea: string; title: string };
function read(): Draft | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(key) || "null");
    if (v && [v.first, v.second, v.idea, v.title].every((x) => typeof x === "string")) return v;
  } catch {}
  return null;
}
export function WorkspaceSparks({
  plan,
  initial,
  onClose,
  onBusy,
}: {
  plan: ReviewPlan;
  initial: string | null;
  onClose: () => void;
  onBusy: (v: boolean) => void;
}) {
  const { notes, refresh, open, startDraft } = useCorpus();
  const router = useRouter();
  const l = useT(LOCAL);
  const available = notes.filter((n) => n.folder !== "Templates");
  const [draft, update] = useState<Draft>(() => {
    const pair = plan.connections.find((p) => connectionId(p) === initial) ?? plan.connections[0];
    const previous = read();
    const picking =
      pair &&
      available.some((n) => n.id === pair.source.id) &&
      available.some((n) => n.id === pair.target.id);
    if (
      previous &&
      !initial &&
      available.some((n) => n.id === previous.first) &&
      available.some((n) => n.id === previous.second)
    )
      return previous;
    return {
      first: picking ? pair.source.id : (available[0]?.id ?? ""),
      second: picking ? pair.target.id : (available[1]?.id ?? ""),
      idea: "",
      title: "",
    };
  });
  const [error, report] = useState(""),
    [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const first = available.find((n) => n.id === draft.first),
    second = available.find((n) => n.id === draft.second);
  const change = (patch: Partial<Draft>) => {
    const next = { ...draft, ...patch };
    update(next);
    try {
      sessionStorage.setItem(key, JSON.stringify(next));
    } catch {}
  };
  const sourceLabel = (n: (typeof available)[number]) =>
    (n.title || snippet(n.content_md, 48) || l("untitled")) + (n.folder ? " · " + n.folder : "");
  function source(which: "first" | "second") {
    const note = which === "first" ? first : second;
    return (
      <div className="min-w-0 flex-1 space-y-2 rounded-corner border border-line bg-bg p-3">
        <SelectControl
          data-spark-source={which}
          title={note && sourceLabel(note)}
          aria-label={which === "first" ? l("firstSource") : l("secondSource")}
          disabled={busy}
          value={note?.id ?? ""}
          onChange={(e) => change({ [which]: e.target.value })}
        >
          {!note && <option value="">{l("chooseSource")}</option>}
          {available.map((n) => (
            <option
              key={n.id}
              disabled={n.id === (which === "first" ? second?.id : first?.id)}
              value={n.id}
            >
              {sourceLabel(n)}
            </option>
          ))}
        </SelectControl>
        <p
          data-spark-excerpt
          className="max-h-36 overflow-y-auto overscroll-contain text-sm leading-relaxed whitespace-pre-wrap text-ink-2 [overflow-wrap:anywhere]"
        >
          {note?.content_md || "—"}
        </p>
      </div>
    );
  }
  const save = async () => {
    if (!first || !second || first.id === second.id || !draft.idea.trim() || lock.current) return;
    lock.current = true;
    report("");
    setBusy(true);
    onBusy(true);
    try {
      const note = blankNote();
      note.title = draft.title.trim() || snippet(draft.idea, 56) || l("sparks");
      note.content_md = draft.idea;
      await execBatch([
        ...insertStatements(note),
        ...[first, second].map((n) => ({
          sql: "INSERT INTO source_links(note_id,source_id,relation) SELECT ?,id,'spark' FROM notes WHERE id=? AND updated_at=? AND deleted_at IS NULL RETURNING source_id",
          params: [note.id, n.id, n.updated_at],
          requireRows: 1,
        })),
      ]);
      try {
        sessionStorage.removeItem(key);
      } catch {}
      await refresh();
      open(note.id);
      onClose();
      router.push("/write");
    } catch {
      report(l("sparkError"));
    } finally {
      onBusy(false);
      setBusy(false);
      lock.current = false;
    }
  };
  if (available.length < 2)
    return (
      <div className="space-y-4 py-2">
        <p>{l(available.length ? "sparkNeedOne" : "sparkNeedTwo")}</p>
        <Button
          variant="primary"
          icon="write"
          onClick={() => {
            startDraft();
            onClose();
            router.push("/write");
          }}
        >
          {l("start")}
        </Button>
      </div>
    );
  return (
    <form
      className="om-form"
      data-manual-spark
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <p>{l("sparkQuestion")}</p>
      <div className="grid items-stretch gap-2 sm:grid-cols-2">
        {source("first")}
        {source("second")}
      </div>
      <label>
        {l("title")}
        <input
          value={draft.title}
          data-spark-title
          placeholder={l("ideaName")}
          disabled={busy}
          onChange={(e) => change({ title: e.target.value })}
        />
      </label>
      <label>
        {l("idea")}
        <textarea
          data-spark-idea
          rows={4}
          placeholder={l("ideaBody")}
          required
          value={draft.idea}
          disabled={busy}
          onChange={(e) => change({ idea: e.target.value })}
        />
      </label>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 text-xs text-ink-2">
          <PixelIcon name="link" />
          {l("linkedSources")}
        </span>
        <Button
          data-spark-save
          type="submit"
          busy={busy}
          disabled={!first || !second || !draft.idea.trim()}
          variant="primary"
          icon="sparks"
        >
          {l("saveSpark")}
        </Button>
      </div>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
