"use client";
import { DrawerNoteEditor } from "@/components/DrawerNoteEditor";
import type { CorpusNote } from "@/lib/corpus";
export function MindDrawerEditor({
  note,
  onBack,
  onOpenInEditor,
  onOpenNote,
}: {
  note: CorpusNote;
  onBack: () => void;
  onOpenInEditor: (id: string) => void;
  onOpenNote: (id: string) => void;
}) {
  return (
    <DrawerNoteEditor
      note={note}
      onClose={onBack}
      onOpenInEditor={onOpenInEditor}
      onOpenNote={onOpenNote}
      presentation="overlay"
      legacyMindHooks
    />
  );
}
