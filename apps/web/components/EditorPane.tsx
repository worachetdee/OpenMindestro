"use client";
import { NoteFiles, TemplateButton } from "./NoteFiles";
import { PixelIcon } from "./PixelIcon";
import { NoteLinks } from "./NoteLinks";
import { createPortal } from "react-dom";
import { useIsDesktop } from "@/lib/useIsDesktop";
import { useDuoPosture } from "@/lib/duo";
import { DraftGreeting } from "./DraftGreeting";
import { GreetingBackdrop } from "./GreetingBackdrop";
import { greetingFor } from "@/lib/greetings";
import { useCompact } from "@/lib/compact";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import TableRow from "@tiptap/extension-table-row";
import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import { Markdown } from "tiptap-markdown";
import { NoteStarterKit } from "@/lib/notestarter";
import { TableNode } from "@/lib/tablenode";
import { stepQuantityKey, TableMath } from "@/lib/tablesum";
import { setMarkdownContent } from "@/lib/markdownentry";
import { getMd } from "@/lib/tiptapmd";
import { applyTableWidths } from "@/lib/tablewidth";
import { applyColTypes, stripColLines } from "@/lib/coltype";
import { DateChip, type DateAsk } from "@/lib/datechip";
import { EV } from "@/lib/events";
import { useImageInsert } from "@/lib/useImageInsert";
import { isImageMime } from "@/lib/attachment-format";
import { ImageNode } from "@/lib/imagenode";
import { type CorpusNote } from "@/lib/corpus";
import { noteTypeTheme } from "@/lib/typetheme";
import { useCorpus } from "@/lib/store";
import { useNoteAutosave } from "@/lib/useNoteAutosave";
import { useWikiSuggest } from "@/lib/useWikiSuggest";
import { countWords } from "@/lib/text";
import { readLang, tr, useLang, useT } from "@/lib/i18n";
import { LOCAL } from "@/locales/local";
import { EDITOR } from "@/locales/editor";
import { ColKindMenu } from "./ColKindMenu";
import { DateChipMenu } from "./DateChipMenu";
import { Toolbar } from "./Toolbar";
import { NoteBelt } from "./NoteBelt";
import { EventStrip } from "./EventStrip";
import { TaskStrip } from "./TaskStrip";
import { GoalTaskSection } from "./GoalTasks";
import { HistoryDrawer } from "./HistoryDrawer";
import { Button } from "./ui/Button";
import { useModelMode } from "@/lib/local-model";
import { useActiveApps } from "@/lib/apps";
import { useRouter } from "@/lib/router";
import { AI } from "@/locales/inference";

function loadMarkdown(editor: Editor, md: string) {
  setMarkdownContent(editor, stripColLines(md), false);
  applyTableWidths(editor, md);
  applyColTypes(editor, md);
}

// A draft gets its final id before the first keystroke, so there is no
// remount or selection reset when the first durable write completes.
export function EditorPane() {
  const { active, draft } = useCorpus();
  const note = active ?? draft;
  return <NoteEditor key={note.id} note={note} fresh={!active} />;
}
export function NoteEditor({
  note,
  fresh = false,
  onOpen,
  onDismiss,
}: {
  note: CorpusNote;
  fresh?: boolean;
  onOpen?: (id: string) => void;
  onDismiss?: () => void;
}) {
  const local = useT(LOCAL);
  const ai = useT(AI);
  const model = useModelMode();
  const chat = useActiveApps().includes("chat");
  const router = useRouter();
  const { mode, notes, save, open, beginNote, openByTitle, trash } = useCorpus();
  const t = useT(EDITOR);
  const lang = useLang();
  const { active: compact } = useCompact();
  const [greeting, setGreeting] = useState("");
  const [showWelcome, setShowWelcome] = useState(fresh);
  useEffect(() => {
    if (fresh) setGreeting(greetingFor(new Date(), lang));
  }, [fresh, lang]);
  useEffect(() => {
    if (fresh || !showWelcome) return;
    const timer = setTimeout(() => setShowWelcome(false), 350);
    return () => clearTimeout(timer);
  }, [fresh, showWelcome]);
  const titleEl = useRef<HTMLTextAreaElement>(null);
  const [title, setTitle] = useState(note.title);
  const [wc, setWc] = useState(note.word_count);
  const [history, setHistory] = useState(false);
  const desktop = useIsDesktop();
  const posture = useDuoPosture();
  const inPane = desktop && (!compact || posture === "book");
  const [historyHost, setHistoryHost] = useState<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    if (!history) return;
    const host = document.createElement("div");
    host.style.display = "contents";
    host.dataset.editorAsideHost = "";
    setHistoryHost(host);
    return () => {
      host.remove();
      setHistoryHost(null);
    };
  }, [history]);
  // Keep the selected revision mounted when the same drawer changes sides.
  useLayoutEffect(() => {
    if (!historyHost) return;
    let frame = 0;
    window.dispatchEvent(new CustomEvent(EV.history, { detail: inPane }));
    const attach = () => {
      const parent = inPane ? document.querySelector("[data-mind-aside]") : document.body;
      if (parent) parent.appendChild(historyHost);
      else frame = requestAnimationFrame(attach);
    };
    attach();
    return () => {
      cancelAnimationFrame(frame);
      window.dispatchEvent(new CustomEvent(EV.history, { detail: false }));
    };
  }, [inPane, historyHost]);
  const [error, setError] = useState("");
  const [theme, setTheme] = useState(noteTypeTheme(note.type_theme));
  const {
    saved,
    failed,
    retry,
    queueSave,
    pendingPatch,
    flushPending,
    flushNote,
    recoveryUnavailable,
  } = useNoteAutosave(save, note);
  const { insert, state: adding } = useImageInsert();
  const editorRef = useRef<Editor | null>(null);
  const loaded = useRef(false);
  const lastMarkdown = useRef(note.content_md);
  const started = useRef(!fresh);
  const { wikiExtension, handleSuggestKey, dropdown } = useWikiSuggest({
    notes,
    noteId: note.id,
    editorRef,
    onOpenTarget: (target) => {
      flushPending();
      void openByTitle(target)
        .then(() => onDismiss?.())
        .catch((e) => setError(String(e)));
    },
  });
  function record(part: Parameters<typeof queueSave>[1]) {
    const first = !started.current;
    if (first) {
      started.current = true;
      beginNote(note);
    }
    queueSave(note.id, part);
    if (first) flushPending();
  }
  function insertFiles(files: File[]) {
    const editor = editorRef.current;
    if (editor) insert(editor, files, setError);
  }
  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions: [
      NoteStarterKit,
      TaskList,
      TaskItem.configure({ nested: true }),
      TableNode.configure({ resizable: false }),
      TableMath,
      TableRow,
      TableHeader,
      TableCell,
      ImageNode,
      Link.configure({
        openOnClick: false,
        HTMLAttributes: { rel: "noreferrer noopener", target: "_blank" },
      }),
      Placeholder.configure({
        placeholder: () =>
          tr(
            document.documentElement.dataset.compactUi
              ? EDITOR.compactWrite
              : started.current
                ? EDITOR.writePlaceholder
                : EDITOR.firstWords,
            readLang(),
          ),
      }),
      Markdown.configure({ html: false, linkify: true }),
      wikiExtension,
      DateChip.configure({
        onAsk: (ask: DateAsk) => window.dispatchEvent(new CustomEvent(EV.dateChip, { detail: ask })),
      }),
    ],
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-label": t("noteBody"),
        "aria-multiline": "true",
        class: "tiptap",
      },
      handlePaste: (_v, e) => {
        const files = Array.from(e.clipboardData?.files ?? []).filter((file) => isImageMime(file.type));
        if (!files.length) return false;
        insertFiles(files);
        return true;
      },
      handleDrop: (_v, e, _slice, moved) => {
        if (moved) return false;
        const files = Array.from(e.dataTransfer?.files ?? []).filter((file) => isImageMime(file.type));
        if (!files.length) return false;
        insertFiles(files);
        return true;
      },
      handleKeyDown: (view, e) =>
        !e.isComposing && (handleSuggestKey(e) || stepQuantityKey(view, e.key)),
      handleClick: (_v, _pos, e) => {
        const anchor = (e.target as Element).closest("a[href]");
        const url = anchor?.getAttribute("href");
        if (!url) return false;
        e.preventDefault();
        if ((e.metaKey || e.ctrlKey) && /^https?:\/\//i.test(url))
          window.open(url, "_blank", "noopener,noreferrer");
        return true;
      },
    },
    onUpdate: ({ editor: ed }) => {
      if (!loaded.current) return;
      const md = getMd(ed);
      if (md === lastMarkdown.current || (!started.current && !md.trim())) return;
      lastMarkdown.current = md;
      const count = countWords(md);
      setWc(count);
      record({ md, wc: count });
    },
  });
  editorRef.current = editor;
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.view.dom.setAttribute("aria-label", t("noteBody"));
    // Refresh the placeholder decoration without changing the document.
    editor.view.dispatch(editor.state.tr);
  }, [editor, t, fresh, compact]);
  useLayoutEffect(() => {
    if (!editor || editor.isDestroyed) return;
    if (!loaded.current) {
      loadMarkdown(editor, note.content_md);
      loaded.current = true;
      if (fresh) editor.commands.focus("end");
      return;
    }
    if (pendingPatch(note.id)) return;
    if (note.content_md !== lastMarkdown.current) {
      loaded.current = false;
      loadMarkdown(editor, note.content_md);
      lastMarkdown.current = note.content_md;
      setWc(note.word_count);
      loaded.current = true;
    }
    setTitle(note.title);
    setTheme(noteTypeTheme(note.type_theme));
  }, [editor, note, pendingPatch, fresh, saved]);
  useLayoutEffect(() => {
    const el = titleEl.current;
    if (!el) return;
    const size = () => {
      el.style.height = "0";
      el.style.height = el.scrollHeight + "px";
    };
    size();
    window.addEventListener("resize", size);
    return () => window.removeEventListener("resize", size);
  }, [title, fresh]);
  useEffect(() => {
    const manual = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        flushPending();
      }
    };
    window.addEventListener("keydown", manual);
    return () => window.removeEventListener("keydown", manual);
  }, [flushPending]);
  const ask = async () => {
    if (model === "workspace") {
      router.push("/settings/models");
      return;
    }
    try {
      await flushNote(note.id);
      if (editorRef.current?.isDestroyed) return;
      // Only a direct editor gesture selects a note. Links cannot preselect one.
      window.dispatchEvent(new CustomEvent(EV.askNote, { detail: note.id }));
    } catch (e) {
      setError(String(e));
    }
  };
  const wandTitle = ai(model === "workspace" ? "choose" : "askNote");
  const showHistory = () => {
    void flushNote(note.id)
      .then(() => setHistory(true))
      .catch((e) => setError(String(e)));
  };
  return (
    <section
      data-editor-pane
      data-draft-editor={fresh || undefined}
      data-editing-note={fresh ? undefined : note.id}
      data-note-anchor={fresh ? undefined : note.id}
      data-note-saved-revision={!fresh && saved ? note.updated_at : undefined}
      className="isolate relative flex min-h-0 min-w-0 flex-1 flex-col"
    >
      {!compact && showWelcome && <GreetingBackdrop faded={!fresh} />}
      {!fresh && (
        <div data-editor-tools className="motion-drop border-b border-line [&>div]:border-b-0">
          <Toolbar
            editor={editor}
            typeTheme={theme ?? undefined}
            typeThemeInherited={!theme}
            onTypeTheme={(v) => {
              setTheme(v);
              record({ type_theme: v });
            }}
            onImageFiles={insertFiles}
            wand={
              chat && (
                <button
                  type="button"
                  data-refine
                  aria-label={wandTitle}
                  title={wandTitle}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => void ask()}
                  className="inline-flex h-8 items-center px-1.5 text-ink-2 hover:bg-spot hover:text-ink"
                >
                  <PixelIcon name="wand" size={14} />
                </button>
              )
            }
            sidebarToggle={
              <button
                data-toggle-mind
                type="button"
                title={local("toggleMind")}
                aria-label={local("toggleMind")}
                className="hidden h-8 min-w-7 items-center justify-center px-1.5 text-ink-2 hover:bg-spot hover:text-ink md:inline-flex"
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent(EV.togglePane, { detail: "mind", cancelable: true }),
                  )
                }
              >
                <PixelIcon name="gps" />
              </button>
            }
            trailing={
              <NoteFiles
                note={note}
                title={title}
                content={() => lastMarkdown.current}
                flush={() => flushNote(note.id)}
                onHistory={showHistory}
                onTrash={async () => {
                  await trash(note.id);
                  onDismiss?.();
                }}
              />
            }
          />
        </div>
      )}
      <div
        data-editor-scroll
        className="relative min-h-0 flex-1 overflow-y-auto"
        data-note-type={theme ?? undefined}
        data-has-strip={fresh ? undefined : ""}
      >
        <DraftGreeting show={showWelcome} leaving={!fresh} greeting={greeting} />
        <div
          data-writing-page
          data-print-root={!fresh || undefined}
          className={`mx-auto max-w-2xl px-6 py-8 ${fresh ? "pt-28" : "transition-[padding] duration-300 ease-out motion-reduce:transition-none"}`}
        >
          <textarea
            rows={1}
            ref={titleEl}
            enterKeyHint="next"
            placeholder={t("untitled")}
            value={title}
            data-note-title
            aria-label={local("noteTitle")}
            onChange={(e) => {
              const value = e.target.value;
              setTitle(value);
              if (started.current || value.trim()) record({ title: value });
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
              if (e.key === "Enter") {
                e.preventDefault();
                editor?.commands.focus("start");
              }
            }}
            className="motion-fade w-full resize-none overflow-hidden bg-transparent font-display text-2xl font-bold leading-tight outline-none placeholder:text-ink-2"
          />
          {!fresh && <NoteBelt note={note} />}
          {!fresh && (note.kind === "task" ? <TaskStrip note={note} /> : <EventStrip note={note} />)}
          <div
            data-draft-page={fresh || undefined}
            className="mx-auto mt-4 min-h-0 w-full max-w-full rounded-corner border border-transparent bg-transparent p-0 transition-[max-width,padding,border-color,background-color,min-height] duration-300 ease-out motion-reduce:transition-none"
          >
            <EditorContent editor={editor} />
          </div>
          {fresh && (
            <div data-draft-actions className="mt-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <TemplateButton />
                </div>
              </div>
            </div>
          )}
          {!fresh && <NoteLinks note={note} onOpen={onOpen} />}
          {note.is_goal === 1 && <GoalTaskSection goal={note} onOpen={onOpen ?? open} />}
        </div>
      </div>
      {(!fresh || adding || error || recoveryUnavailable) && (
        <footer
          data-save-warning={failed || recoveryUnavailable || undefined}
          data-editor-status
          data-save-state={failed ? "failed" : saved ? "saved" : "pending"}
          className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-2 text-xs text-ink-2"
        >
          {!fresh && <span>{t("wordsCount", { n: wc })}</span>}
          {!fresh &&
            (failed ? (
              <Button variant="quiet" onClick={retry}>
                {t("retrySave")}
              </Button>
            ) : (
              <span>{saved ? (mode === "memory" ? local("inTab") : t("saved")) : t("saving")}</span>
            ))}
          {recoveryUnavailable && <span role="alert">{t("recoveryUnavailable")}</span>}
          {adding && <span>{t(adding === "adding" ? "addingImage" : "imageCancelled")}</span>}
          {error && (
            <button role="alert" onClick={() => setError("")}>
              {error} ×
            </button>
          )}
        </footer>
      )}
      {dropdown}
      <ColKindMenu editor={editor} />
      <DateChipMenu editor={editor} />
      {history &&
        historyHost &&
        editor &&
        createPortal(
          <HistoryDrawer
            variant={inPane ? "pane" : "overlay"}
            noteId={note.id}
            onRestore={(name, md) => {
              loaded.current = false;
              loadMarkdown(editor, md);
              loaded.current = true;
              lastMarkdown.current = md;
              setTitle(name);
              setWc(countWords(md));
              record({ restorePoint: true, title: name, md, wc: countWords(md) });
              flushPending();
              setHistory(false);
            }}
            onClose={() => setHistory(false)}
          />,
          historyHost,
        )}
    </section>
  );
}
