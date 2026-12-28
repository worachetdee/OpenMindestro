"use client";
import { Fragment, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "@/lib/router";
import { useT } from "@/lib/i18n";
import { useDialog } from "@/lib/useDialog";
import { useCorpus } from "@/lib/store";
import { ORGANIZATION } from "@/locales/organization";
import { SPARKS } from "@/locales/sparks";
import { IMPORT_FILING } from "@/locales/import-filing";
import { canLink, hideReviewed, linkReviewed, moveReviewed } from "@/lib/organization/store";
import {
  GROUP_SIZE,
  validDestination,
  type Entry,
  type IndexedNote,
  type Topic,
} from "@/lib/organization/plan";
import type { ReviewState } from "@/lib/organization/useOrganization";
import { Button } from "./ui/Button";
import { SuggestionField } from "./ui/FormField";
import { PixelIcon } from "./PixelIcon";
import { connectionId, WorkspaceSparks } from "./WorkspaceSparks";
type Category = "topics" | "related" | "copies" | "sparks";
const categories: Category[] = ["topics", "related", "copies", "sparks"];
const group = "min-w-0 rounded-plate border border-line bg-surface p-4";
const description = "text-sm leading-relaxed text-ink-2";
const selectionKey = (notes: Entry[]) =>
  JSON.stringify(notes.map((note) => [note.id, note.updated_at]));
function ReviewBatch({
  notes,
  busy,
  children,
}: {
  notes: IndexedNote[];
  busy: boolean;
  children: (page: IndexedNote[]) => ReactNode;
}) {
  const t = useT(ORGANIZATION);
  const [page, setPage] = useState(0);
  const last = Math.max(0, Math.ceil(notes.length / GROUP_SIZE) - 1);
  const start = Math.min(last, page) * GROUP_SIZE;
  const rows = notes.slice(start, start + GROUP_SIZE);
  return (
    <>
      {last > 0 && (
        <div className="mt-2 flex items-center gap-1">
          <span className="flex-1 text-xs leading-5 text-ink-2">
            {t("page", { start: start + 1, end: start + rows.length, count: notes.length })}
          </span>
          <Button
            size="small"
            data-review-previous
            iconOnly
            icon="chevronLeft"
            aria-label={t("previous")}
            disabled={busy || !start}
            onClick={() => setPage(start / GROUP_SIZE - 1)}
          />
          <Button
            size="small"
            data-review-next
            iconOnly
            icon="chevronRight"
            aria-label={t("next")}
            disabled={busy || page >= last}
            onClick={() => setPage(page + 1)}
          />
        </div>
      )}
      <Fragment key={selectionKey(rows)}>{children(rows)}</Fragment>
    </>
  );
}
function FolderGroup({
  topic,
  folders,
  expanded,
  busy,
  onMove,
  onDismiss,
}: {
  topic: Topic;
  folders: string[];
  expanded: boolean;
  busy: boolean;
  onMove: (notes: IndexedNote[], folder: string) => void;
  onDismiss: (notes: IndexedNote[]) => void;
}) {
  return (
    <details className={`${group} group`} data-review-topic={topic.folder} open={expanded}>
      <summary className="flex cursor-pointer list-none items-center gap-1.5 text-sm font-medium [&::-webkit-details-marker]:hidden">
        <span className="shrink-0 text-ink-2 group-open:rotate-90">
          <PixelIcon name="chevronRight" size={14} />
        </span>
        <span className="min-w-0 break-words">{topic.folder}</span>
        <span className="shrink-0 text-ink-2">· {topic.notes.length}</span>
      </summary>
      <ReviewBatch notes={topic.notes} busy={busy}>
        {(notes) => (
          <FolderSelection
            notes={notes}
            name={topic.folder}
            folders={folders}
            busy={busy}
            onMove={onMove}
            onDismiss={onDismiss}
          />
        )}
      </ReviewBatch>
    </details>
  );
}
function FolderSelection({
  notes,
  name,
  folders,
  busy,
  onMove,
  onDismiss,
}: {
  notes: IndexedNote[];
  name: string;
  folders: string[];
  busy: boolean;
  onMove: (notes: IndexedNote[], folder: string) => void;
  onDismiss: (notes: IndexedNote[]) => void;
}) {
  const t = useT(ORGANIZATION);
  const f = useT(IMPORT_FILING);
  const [folder, setFolder] = useState(name);
  const [chosen, setChosen] = useState(() => new Set<string>());
  const all = chosen.size === notes.length;
  const valid = validDestination(folder.trim());
  return (
    <>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <SuggestionField
          className="flex-1"
          label={t("folder")}
          value={folder}
          disabled={busy}
          options={folders}
          data-review-folder
          maxLength={128}
          onValue={setFolder}
          error={valid ? undefined : t("invalidFolder")}
        />
        <Button
          size="small"
          variant="quiet"
          disabled={busy}
          data-review-all
          onClick={() => setChosen(new Set(all ? [] : notes.map((n) => n.id)))}
        >
          {f(all ? "clear" : "all")}
        </Button>
      </div>
      <ul className="mt-3 max-h-52 divide-y divide-line overflow-y-auto border-y border-line">
        {notes.map((note) => (
          <li key={note.id}>
            <label className="flex cursor-pointer items-start gap-3 py-2 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 shrink-0 accent-ink"
                data-review-select={note.id}
                disabled={busy}
                checked={chosen.has(note.id)}
                onChange={(e) => {
                  const next = new Set(chosen);
                  if (e.target.checked) next.add(note.id);
                  else next.delete(note.id);
                  setChosen(next);
                }}
              />
              <span className="min-w-0 break-words">{note.title || t("untitled")}</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        <Button variant="quiet" data-review-dismiss disabled={busy} onClick={() => onDismiss(notes)}>
          {t("dismiss")}
        </Button>
        <Button
          data-review-move
          variant="primary"
          disabled={!chosen.size || !valid || busy}
          onClick={() =>
            onMove(
              notes.filter((n) => chosen.has(n.id)),
              folder.trim(),
            )
          }
        >
          {chosen.size ? t("move", { count: chosen.size }) : t("moveNotes")}
        </Button>
      </div>
    </>
  );
}
export function WorkspaceReview({
  state,
  enabled,
  startSpark,
  toggle,
  rescan,
  onClose,
}: {
  state: ReviewState;
  enabled: boolean;
  startSpark?: boolean;
  toggle: () => void;
  rescan: () => void;
  onClose: () => void;
}) {
  const { phase, scanned, total, plan } = state;
  const t = useT(ORGANIZATION),
    s = useT(SPARKS);
  const router = useRouter();
  const { open, refresh } = useCorpus();
  const root = useRef<HTMLDivElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<Category>(() =>
    startSpark
      ? "sparks"
      : plan.topics.length
        ? "topics"
        : plan.connections.length
          ? "related"
          : plan.copies.length
            ? "copies"
            : "topics",
  );
  const [pair, setPair] = useState<string | null>(null);
  const [limit, setLimit] = useState(8);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState(false);
  const [undo, setUndo] = useState<Entry[]>([]);
  const [saving, setSaving] = useState(false);
  const [sparkBusy, setSparkBusy] = useState(false);
  const lock = useRef(false);
  const busy = saving || sparkBusy;
  const reviewing = busy || phase !== "ready";
  useDialog(root, onClose, { dismissible: !busy });
  const counts = {
    topics: plan.topics.length,
    related: plan.connections.length,
    copies: plan.copies.length,
    sparks: 0,
  };
  const status =
    phase === "scanning"
      ? t("progress", { done: scanned, total })
      : phase === "ready"
        ? t("ready", { count: total })
        : t(phase);
  const switchTab = (next: Category, nextPair: string | null = null) => {
    setTab(next);
    setPair(nextPair);
    setLimit(8);
    setError(false);
    setNotice("");
    scroll.current?.scrollTo({ top: 0 });
  };
  const perform = async (work: () => Promise<string>, edits = true) => {
    if (busy || lock.current) return;
    lock.current = true;
    setSaving(true);
    setError(false);
    setNotice("");
    try {
      const result = await work();
      if (edits) await refresh();
      setNotice(result);
    } catch {
      setError(true);
    } finally {
      rescan();
      setSaving(false);
      lock.current = false;
    }
  };
  const dismiss = (notes: IndexedNote[], kind: Parameters<typeof hideReviewed>[1]) =>
    void perform(async () => {
      await hideReviewed(notes, kind);
      return t("dismissed");
    }, false);
  const noteLink = (note: Entry) => (
    <button
      key={note.id}
      type="button"
      data-review-open-note={note.id}
      disabled={busy}
      onClick={() => {
        open(note.id);
        onClose();
        router.push("/write");
      }}
      className="flex w-full items-start gap-2 rounded-corner-sm px-1 py-1.5 text-left text-sm hover:bg-spot focus-visible:ring-2 focus-visible:ring-ink focus-visible:outline-none"
    >
      <span className="mt-0.5 shrink-0 text-ink-2">
        <PixelIcon name="file" size={14} />
      </span>
      <span className="min-w-0 flex-1 break-words">
        {note.title || t("untitled")}
        <span className="ml-2 text-xs text-ink-2">{note.folder || t("loose")}</span>
      </span>
      <span className="mt-1 shrink-0 text-ink-2">
        <PixelIcon name="chevronRight" size={12} />
      </span>
    </button>
  );
  return createPortal(
    <div
      data-workspace-review
      className="fixed inset-0 z-dialog flex items-center justify-center scrim p-2 pt-[max(.5rem,env(safe-area-inset-top))] pb-[max(.5rem,env(safe-area-inset-bottom))] sm:p-6"
      onClick={(event) => {
        if (!busy && event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="review-title"
        ref={root}
        tabIndex={-1}
        className={`flex min-h-0 w-full flex-col overflow-hidden rounded-plate border border-line-strong bg-bg text-ink outline-none ${startSpark ? "max-h-[min(100%,46rem)] max-w-xl" : "h-full max-h-[44rem] max-w-2xl"}`}
      >
        <header className="shrink-0 p-3 pb-2 sm:p-5 sm:pb-3">
          <div className="flex items-center justify-between gap-2">
            <h2
              id="review-title"
              tabIndex={-1}
              data-dialog-initial-focus
              className="flex items-center gap-2 font-display text-xl font-bold outline-none"
            >
              {startSpark ? (
                <>
                  <PixelIcon name="north-star" size={22} />
                  {s("title")}
                </>
              ) : (
                t("title")
              )}
            </h2>
            <Button
              data-review-close
              size="regular"
              disabled={busy}
              variant="quiet"
              icon="close"
              iconOnly
              aria-label={t("close")}
              onClick={onClose}
            />
          </div>
          {!startSpark && (
            <>
              <div className="mt-1 flex flex-wrap items-center gap-x-2">
                <span role="status" className="text-xs leading-5 text-ink-2">
                  {status}
                </span>
                <Button
                  size="small"
                  variant="quiet"
                  data-review-toggle
                  disabled={busy}
                  onClick={() => {
                    toggle();
                    setError(false);
                    setNotice("");
                    setUndo([]);
                  }}
                >
                  {t(enabled ? "pause" : "resume")}
                </Button>
                {phase === "failed" && (
                  <Button size="small" data-review-retry disabled={busy} onClick={rescan}>
                    {t("retry")}
                  </Button>
                )}
              </div>
              {phase === "scanning" && (
                <progress
                  aria-label={status}
                  className="mt-1 h-1 w-full accent-ink"
                  max={Math.max(1, total)}
                  value={scanned}
                />
              )}
              <div
                role="group"
                aria-label={t("title")}
                className="mt-2 grid grid-cols-2 gap-1 sm:grid-cols-4"
              >
                {categories.map((id) => (
                  <Button
                    data-review-tab={id}
                    key={id}
                    selected={id === tab}
                    variant="choice"
                    disabled={busy}
                    onClick={() => switchTab(id)}
                    className="min-w-0"
                  >
                    {id === "sparks" ? s("title") : t(id)}
                    {counts[id] > 0 && <span className="text-xs text-ink-2">{counts[id]}</span>}
                  </Button>
                ))}
              </div>
            </>
          )}
        </header>
        {error && (
          <p role="alert" className="px-4 pb-2 text-sm leading-5 text-flag">
            {t("changed")}
          </p>
        )}
        {(notice || undo.length > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-spot px-4 py-1.5 text-sm">
            <span className="min-w-0 flex-1 break-words" role="status">
              {notice}
            </span>
            {undo.length > 0 && (
              <Button
                variant="secondary"
                icon="undo"
                data-review-undo
                disabled={busy}
                onClick={() =>
                  void perform(async () => {
                    await moveReviewed(undo, null);
                    setUndo([]);
                    return t("undone");
                  })
                }
              >
                {t("undo")}
              </Button>
            )}
          </div>
        )}
        <div
          ref={scroll}
          data-review-panel={tab}
          className="min-h-0 flex-auto space-y-3 overflow-y-auto overscroll-contain border-t border-line p-3 sm:p-5"
        >
          {tab === "sparks" ? (
            <WorkspaceSparks plan={plan} initial={pair} onBusy={setSparkBusy} onClose={onClose} />
          ) : !enabled ? (
            <p className={description}>{t("privacy")}</p>
          ) : !counts[tab] ? (
            <p className={description}>{phase === "ready" ? t("empty") : status}</p>
          ) : (
            <>
              <p className={description}>
                {t(tab === "topics" ? "topicHint" : tab === "related" ? "relatedHint" : "copyHint")}
              </p>
              {tab === "topics" &&
                plan.topics.slice(0, limit).map((topic, i) => (
                  <FolderGroup
                    key={topic.folder}
                    topic={topic}
                    folders={plan.folders}
                    expanded={i === 0}
                    busy={reviewing}
                    onDismiss={(rows) => dismiss(rows, "folder")}
                    onMove={(rows, folder) =>
                      void perform(async () => {
                        setUndo(await moveReviewed(rows, folder));
                        return t("moved", { count: rows.length, folder });
                      })
                    }
                  />
                ))}
              {tab === "copies" &&
                plan.copies.slice(0, limit).map((grouped) => (
                  <div className={group} key={grouped[0]!.digest} data-review-copy>
                    <ReviewBatch notes={grouped} busy={busy}>
                      {(rows) => (
                        <>
                          {rows.map(noteLink)}
                          <div className="mt-2 flex justify-end">
                            <Button
                              size="small"
                              variant="quiet"
                              disabled={busy}
                              data-review-dismiss
                              onClick={() => dismiss(rows, "copy")}
                            >
                              {t("dismiss")}
                            </Button>
                          </div>
                        </>
                      )}
                    </ReviewBatch>
                  </div>
                ))}
              {tab === "related" &&
                plan.connections.slice(0, limit).map((pair) => (
                  <article className={group} key={connectionId(pair)} data-review-connection>
                    {noteLink(pair.source)}
                    {noteLink(pair.target)}
                    <p className="my-2 text-xs leading-relaxed break-words text-ink-2">
                      {t("match", { words: pair.words.join(" · ") })}
                    </p>
                    {canLink(pair) && (
                      <p className="mb-3 text-xs leading-5 break-words text-ink-2">
                        {pair.source.title || t("untitled")} → [[{pair.target.title}]]
                      </p>
                    )}
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <Button
                        size="small"
                        variant="quiet"
                        disabled={busy}
                        data-review-dismiss
                        onClick={() => dismiss([pair.source], `pair:${pair.target.id}`)}
                      >
                        {t("dismiss")}
                      </Button>
                      {canLink(pair) && (
                        <Button
                          size="small"
                          icon="link"
                          disabled={busy}
                          data-review-link
                          onClick={() =>
                            void perform(async () => {
                              await linkReviewed(pair);
                              return t("linked");
                            })
                          }
                        >
                          {t("link")}
                        </Button>
                      )}
                      <Button
                        size="small"
                        icon="north-star"
                        disabled={busy}
                        data-review-explore
                        onClick={() => switchTab("sparks", connectionId(pair))}
                      >
                        {t("trySpark")}
                      </Button>
                    </div>
                  </article>
                ))}
              {counts[tab] > limit && (
                <Button onClick={() => setLimit((v) => v + 8)} disabled={busy}>
                  {t("more")}
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
