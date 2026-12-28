"use client";
import { ChatMarkdown } from "@/components/ChatMarkdown";
import { DrawerNoteEditor } from "@/components/DrawerNoteEditor";
import { DrawerFrame } from "@/components/DrawerFrame";
import { GoalTaskSection } from "@/components/GoalTasks";
import { NodePeek } from "@/components/NodePeek";
import { PixelIcon } from "@/components/PixelIcon";
import { Button } from "@/components/ui/Button";
import { WorkIcon } from "@/components/WorkIcon";
import { TaskStrip } from "@/components/TaskStrip";
import type { ReactNode } from "react";
import type { CorpusNote } from "@/lib/corpus";
import { useT } from "@/lib/i18n";
import { useCorpus } from "@/lib/store";
import { timeAgoShort } from "@/lib/time";
import { noteTypeTheme } from "@/lib/typetheme";
import { APPS } from "@/locales/apps";
export function NoteDrawer({
  note,
  onClose,
  onOpenInEditor,
  onOpenNote,
  onPickNode,
  mode = "preview",
  hook,
  widthKey,
  contentFloor = 320,
  contentOverlap = 0,
  children,
}: {
  note: CorpusNote | null;
  onClose: () => void;
  onOpenInEditor: (id: string) => void;
  onOpenNote?: (id: string) => void;
  onPickNode?: (node: { id: string | null; title: string }) => void;
  mode?: "preview" | "editor";
  hook: string;
  widthKey: string;
  contentFloor?: number;
  contentOverlap?: number;
  children: (
    contentRoom: number | null,
    view: {
      paneFits: boolean;
      shown: boolean;
    },
  ) => ReactNode;
}) {
  const t = useT(APPS);
  const { notes } = useCorpus();
  return (
    <DrawerFrame<CorpusNote>
      subject={note}
      hookOf={() => ({ [hook]: "", "data-drawer": "" })}
      ariaLabelOf={(held) => held.title || "—"}
      alive={(held) => notes.some((n) => n.id === held.id)}
      widthKey={widthKey}
      contentFloor={contentFloor}
      fill
      animateOpen
      contentOverlap={contentOverlap}
      onClose={onClose}
      inner={(paneNote, { paneFits, shown }) => {
        if (mode === "editor") {
          return (
            <DrawerNoteEditor
              note={paneNote}
              onClose={onClose}
              onOpenInEditor={onOpenInEditor}
              onOpenNote={onOpenNote ?? onOpenInEditor}
            />
          );
        }
        const isTask = paneNote.kind === "task";
        const noteTheme = noteTypeTheme(paneNote.type_theme);
        return (
          <div
            data-note-preview={paneNote.id}
            data-note-type={noteTheme ?? undefined}
            className="flex min-h-0 flex-1 flex-col"
          >
            <header className="flex items-center gap-2 border-b border-line px-4 py-2.5">
              {isTask ? (
                <WorkIcon
                  goal={paneNote.is_goal === 1}
                  noteId={paneNote.id}
                  status={paneNote.task_status}
                />
              ) : (
                <span
                  data-note-file-icon
                  aria-hidden
                  className="inline-flex shrink-0 items-center text-ink-2"
                >
                  <PixelIcon name="file" size={12} />
                </span>
              )}
              <h2 data-note-title className="min-w-0 flex-1 truncate font-display text-sm font-medium">
                {paneNote.title || "—"}
              </h2>
              <Button
                size="small"
                variant="secondary"
                data-drawer-open
                onClick={() => onOpenInEditor(paneNote.id)}
              >
                {t("openInEditor")}
              </Button>
              <Button
                size="small"
                variant="quiet"
                icon="close"
                iconOnly
                data-drawer-close
                onClick={onClose}
                aria-label={t("close")}
                title={t("close")}
              />
            </header>

            {isTask && (
              <div className="border-b border-line px-4 pb-2 pt-1">
                <TaskStrip note={paneNote} />
              </div>
            )}
            <div className="flex items-center gap-2 border-b border-line px-4 py-1.5 text-3xs text-ink-2">
              {paneNote.folder && (
                <span className="inline-flex min-w-0 items-center gap-1">
                  <PixelIcon name="project" size={11} />
                  <span className="truncate">{paneNote.folder}</span>
                </span>
              )}
              <span className="flex-1" />
              <span>{timeAgoShort(paneNote.updated_at)}</span>
            </div>
            <div data-note-prose className="min-h-0 flex-1 overflow-y-auto px-4 py-3 text-sm">
              {paneNote.content_md.trim() ? (
                <ChatMarkdown text={paneNote.content_md} onWiki={() => onOpenInEditor(paneNote.id)} />
              ) : (
                <p className="text-ink-2">—</p>
              )}
              {paneNote.is_goal === 1 && (
                <GoalTaskSection goal={paneNote} onOpen={onOpenInEditor} className="mt-8" />
              )}
            </div>

            {paneFits && (
              <div data-drawer-peek className="h-44 shrink-0 border-t border-line">
                <NodePeek
                  noteId={paneNote.id}
                  card={false}
                  visible={shown}
                  onPick={(node) =>
                    onPickNode ? onPickNode(node) : node.id && onOpenInEditor(node.id)
                  }
                />
              </div>
            )}
          </div>
        );
      }}
    >
      {children}
    </DrawerFrame>
  );
}
