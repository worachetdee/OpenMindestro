"use client";
import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import { NoteStarterKit as StarterKit } from "@/lib/notestarter";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import TableRow from "@tiptap/extension-table-row";
import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import { Markdown } from "tiptap-markdown";
import { NoteBelt } from "@/components/NoteBelt";
import { GoalTaskSection } from "@/components/GoalTasks";
import { PixelIcon } from "@/components/PixelIcon";
import { EventStrip } from "@/components/EventStrip";
import { TaskStrip } from "@/components/TaskStrip";
import type { CorpusNote } from "@/lib/corpus";
import { applyColTypes, stripColLines } from "@/lib/coltype";
import { tr, useLang, useT } from "@/lib/i18n";
import { ImageNode } from "@/lib/imagenode";
import { useCorpus } from "@/lib/store";
import { TableNode } from "@/lib/tablenode";
import { applyTableWidths } from "@/lib/tablewidth";
import { countWords } from "@/lib/text";
import { getMd } from "@/lib/tiptapmd";
import { setMarkdownContent } from "@/lib/markdownentry";
import { noteTypeTheme } from "@/lib/typetheme";
import { DRAWER_CONTROL } from "@/lib/ui";
import { useNoteAutosave } from "@/lib/useNoteAutosave";
import { Button } from "@/components/ui/Button";
import { APPS } from "@/locales/apps";
import { EDITOR, TOOL_TIPS } from "@/locales/editor";
const LIGHT_TOOLS: {
  key: string;
  label: string;
  title: string;
  run: (editor: Editor) => void;
  active: (editor: Editor) => boolean;
  block?: true;
}[] = [
  {
    key: "bold",
    label: "B",
    title: "Bold",
    run: (editor) => editor.chain().focus().toggleBold().run(),
    active: (editor) => editor.isActive("bold"),
  },
  {
    key: "italic",
    label: "I",
    title: "Italic",
    run: (editor) => editor.chain().focus().toggleItalic().run(),
    active: (editor) => editor.isActive("italic"),
  },
  {
    key: "heading",
    label: "H",
    title: "Heading 2",
    block: true,
    run: (editor) => editor.chain().focus().toggleHeading({ level: 2 }).run(),
    active: (editor) => editor.isActive("heading", { level: 2 }),
  },
  {
    key: "bullet",
    label: "•",
    title: "Bullet list",
    block: true,
    run: (editor) => editor.chain().focus().toggleBulletList().run(),
    active: (editor) => editor.isActive("bulletList"),
  },
];
function putDrawerMd(editor: Editor, md: string): void {
  setMarkdownContent(editor, stripColLines(md), false);
  applyTableWidths(editor, md);
  applyColTypes(editor, md);
}
export function DrawerNoteEditor({
  note,
  onClose,
  onOpenInEditor,
  onOpenNote,
  presentation = "contained",
  legacyMindHooks = false,
}: {
  note: CorpusNote;
  onClose: () => void;
  onOpenInEditor: (id: string) => void;
  onOpenNote: (id: string) => void;
  presentation?: "overlay" | "contained";
  legacyMindHooks?: boolean;
}) {
  const ta = useT(APPS);
  const te = useT(EDITOR);
  const lang = useLang();
  const tip = (title: string) => tr(TOOL_TIPS[title] ?? { en: title }, lang);
  const { dbErrorKind, save } = useCorpus();
  const {
    saved,
    failed,
    recoveryUnavailable,
    retry,
    pendingPatch,
    markSaved,
    queueSave,
    flushPending,
    flushOther,
  } = useNoteAutosave(save, note);
  const loadedRef = useRef<string | null>(null);
  const seatingRef = useRef(false);
  const savedRef = useRef(saved);
  savedRef.current = saved;
  const titleRef = useRef(note.title);
  const [title, setTitle] = useState(note.title);
  const noteTheme = noteTypeTheme(note.type_theme);
  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] } }),
      TaskList,
      TaskItem.configure({ nested: true }),
      TableNode.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      ImageNode,
      Link.configure({ openOnClick: false }),
      Placeholder.configure({ placeholder: te("writePlaceholder") }),
      Markdown.configure({ html: false, linkify: true }),
    ],
    editorProps: {
      attributes: {
        class: "tiptap tiptap-rail min-h-full",
        role: "textbox",
        "aria-label": te("noteBody"),
        "aria-multiline": "true",
        "data-drawer-note-body": "",
        ...(legacyMindHooks ? { "data-mind-drawer-body": "" } : {}),
      },
    },
    onUpdate: ({ editor: current }) => {
      if (seatingRef.current) return;
      const id = loadedRef.current;
      if (!id) return;
      const md = getMd(current);
      queueSave(id, { md, wc: countWords(md) });
    },
  });
  useEffect(() => {
    if (!editor) return;
    const fresh = loadedRef.current !== note.id;
    if (fresh) {
      flushOther(note.id);
      loadedRef.current = note.id;
      const localPatch = pendingPatch(note.id);
      titleRef.current = localPatch?.title ?? note.title;
      setTitle(titleRef.current);
      seatingRef.current = true;
      try {
        putDrawerMd(editor, localPatch?.content_md ?? note.content_md);
      } finally {
        seatingRef.current = false;
      }
      markSaved();
      return;
    }
    if (!savedRef.current) return;
    if (note.title !== titleRef.current) {
      titleRef.current = note.title;
      setTitle(note.title);
    }
    if (note.content_md === getMd(editor)) return;
    const at = editor.state.selection.from;
    seatingRef.current = true;
    try {
      putDrawerMd(editor, note.content_md);
    } finally {
      seatingRef.current = false;
    }
    const size = editor.state.doc.content.size;
    editor.commands.setTextSelection(Math.min(at, Math.max(0, size - 1)));
  }, [editor, note.id, note.title, note.content_md, flushOther, markSaved, saved]);
  const leave = (next: () => void) => {
    flushPending();
    next();
  };
  const live = editor?.isFocused ? editor : null;
  return (
    <section
      data-drawer-note-editor={note.id}
      data-note-saved-revision={saved ? note.updated_at : undefined}
      data-note-type={noteTheme ?? undefined}
      {...(legacyMindHooks ? { "data-mind-drawer-editor": note.id } : {})}
      className={
        presentation === "overlay"
          ? "absolute inset-0 z-[5] flex min-h-0 flex-col"
          : "flex min-h-0 flex-1 flex-col"
      }
    >
      {presentation === "overlay" && (
        <span
          aria-hidden
          data-drawer-note-morph-shell
          {...(legacyMindHooks ? { "data-mind-drawer-morph-shell": "" } : {})}
          className="absolute inset-0 z-0 bg-surface"
          style={{ viewTransitionName: "mind-drawer-note" }}
        />
      )}
      <div
        data-drawer-note-editor-face
        {...(legacyMindHooks ? { "data-mind-drawer-editor-face": "" } : {})}
        className={`${presentation === "overlay" ? "relative z-[1] " : ""}flex min-h-0 flex-1 flex-col`}
      >
        <header className="flex h-[54px] shrink-0 items-center gap-2 border-b border-line px-3">
          <div
            data-drawer-note-editor-tools
            {...(legacyMindHooks ? { "data-mind-drawer-editor-tools": "" } : {})}
            className="flex min-w-0 flex-1 items-center gap-0.5"
          >
            {LIGHT_TOOLS.map((tool) => (
              <button
                key={tool.key}
                type="button"
                data-drawer-note-tool={tool.key}
                {...(legacyMindHooks ? { "data-mind-drawer-tool": tool.key } : {})}
                title={tip(tool.title)}
                aria-label={tip(tool.title)}
                aria-pressed={live ? tool.active(live) : false}
                disabled={Boolean(tool.block && live?.isActive("table"))}
                onMouseDown={(event) => {
                  event.preventDefault();
                  if (!editor) return;
                  if (tool.block && editor.isActive("table")) return;
                  tool.run(editor);
                }}
                className="inline-flex h-7 min-w-7 items-center justify-center rounded-corner-sm px-1 text-xs text-ink-2 hover:bg-spot hover:text-ink aria-pressed:bg-spot aria-pressed:text-ink disabled:opacity-40 disabled:hover:bg-transparent"
              >
                <span className={tool.key === "italic" ? "italic" : undefined}>{tool.label}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            data-drawer-note-open-editor
            {...(legacyMindHooks ? { "data-mind-drawer-open-editor": "" } : {})}
            onClick={() => leave(() => onOpenInEditor(note.id))}
            className={`${DRAWER_CONTROL.standalone} shrink-0 px-2 text-2xs text-ink`}
          >
            {ta("openInEditor")}
          </button>
          <button
            type="button"
            data-drawer-note-close
            {...(legacyMindHooks ? { "data-mind-drawer-editor-close": "" } : {})}
            onClick={() => leave(onClose)}
            aria-label={ta("close")}
            title={ta("close")}
            className={`${DRAWER_CONTROL.standalone} shrink-0`}
          >
            <PixelIcon name="close" size={14} />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="w-full px-4 py-5">
            <input
              data-drawer-note-title
              data-note-title
              enterKeyHint="next"
              {...(legacyMindHooks ? { "data-mind-drawer-title": "" } : {})}
              value={title}
              onChange={(event) => {
                const next = event.target.value;
                titleRef.current = next;
                setTitle(next);
                queueSave(note.id, { title: next });
              }}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                if (event.key === "Enter") {
                  event.preventDefault();
                  editor?.commands.focus("start");
                }
              }}
              placeholder={te("untitled")}
              className="w-full bg-transparent font-display text-lg font-semibold leading-tight text-ink outline-none placeholder:text-ink-2"
            />
            <NoteBelt note={note} />
            {note.kind === "task" && <TaskStrip note={note} />}
            {note.kind === "note" && <EventStrip note={note} />}
            <div
              data-drawer-note-content
              {...(legacyMindHooks ? { "data-mind-drawer-content": "" } : {})}
              className="mt-4 min-h-24"
              onClick={() => editor?.commands.focus()}
            >
              <EditorContent editor={editor} />
            </div>
            {note.is_goal === 1 && <GoalTaskSection goal={note} onOpen={onOpenNote} className="mt-8" />}
          </div>
        </div>
        <footer className="flex min-h-9 shrink-0 flex-wrap items-center gap-2 border-t border-line px-4 text-xs text-ink-2">
          <span className={failed || dbErrorKind === "write" ? "text-flag" : undefined}>
            {failed || dbErrorKind === "write" ? te("notSaved") : saved ? te("saved") : te("saving")}
          </span>
          {failed && (
            <Button size="compact" variant="quiet" data-save-retry onClick={retry}>
              {te("retrySave")}
            </Button>
          )}
          {recoveryUnavailable && <span className="text-flag">{te("recoveryUnavailable")}</span>}
        </footer>
      </div>
    </section>
  );
}
