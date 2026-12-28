"use client";
import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { useRouter } from "@/lib/router";
import { MindDrawerEditor } from "@/components/MindDrawerEditor";
import { MindSpace } from "@/components/MindSpace";
import { publishDuoBookMind, useDuoPosture, type DuoPosture } from "@/lib/duo";
import { useCorpus } from "@/lib/store";
import { useMindDrawerMorph } from "@/lib/useMindDrawerMorph";
const BOTH_HALVES: readonly DuoPosture[] = ["book", "desk"];
export function NotesMindPage({
  page = "notes",
  halves = BOTH_HALVES,
  noteId: heldId,
  onNoteId,
}: {
  page?: "notes" | "tasks";
  halves?: readonly DuoPosture[];
  noteId?: string | null;
  onNoteId?: (id: string | null) => void;
} = {}) {
  const router = useRouter();
  const { notes, open } = useCorpus();
  const morph = useMindDrawerMorph();
  const duo = useDuoPosture();
  const shown = duo !== null && halves.includes(duo);
  const [noteId, setNoteId] = useState<string | null>(heldId ?? null);
  const note = noteId ? (notes.find((n) => n.id === noteId) ?? null) : null;
  const controlled = onNoteId !== undefined;
  useEffect(() => {
    if (!controlled || (heldId ?? null) === noteId) return;
    const next = heldId ?? null;
    const frame = requestAnimationFrame(() => morph(() => setNoteId(next), next ? "open" : "close"));
    return () => cancelAnimationFrame(frame);
  }, [controlled, heldId]);
  const choose = useCallback(
    (id: string | null) => {
      if (onNoteId) onNoteId(id);
      else morph(() => setNoteId(id), id ? "open" : "close");
    },
    [morph, onNoteId],
  );
  useLayoutEffect(() => {
    if (!duo && document.documentElement.dataset.duo) return;
    publishDuoBookMind(shown);
    return () => publishDuoBookMind(false);
  }, [duo, shown]);
  const [live, setLive] = useState(false);
  useEffect(() => {
    if (shown) {
      setLive(true);
      return;
    }
    const timer = setTimeout(() => setLive(false), 320);
    return () => clearTimeout(timer);
  }, [shown]);
  const preview = useCallback(
    (id: string) => {
      choose(id);
    },
    [choose],
  );
  const close = useCallback(() => choose(null), [choose]);
  return (
    <aside
      data-notes-mind={shown ? "open" : "hidden"}
      data-page-mind={page}
      data-mind-pane={shown ? "open" : undefined}
      inert={!shown}
      className="relative hidden min-h-0 flex-col overflow-hidden rounded-corner border border-line-strong bg-surface"
    >
      {live && (
        <div className="relative min-h-0 flex-1">
          <MindSpace
            variant="pane"
            editorNoteId={null}
            drawerEditing={Boolean(note)}
            drawerNoteId={note?.id ?? null}
            onPreview={preview}
            onFull={() => router.push("/mind")}
          />
          {note && (
            <MindDrawerEditor
              note={note}
              onBack={close}
              onOpenNote={preview}
              onOpenInEditor={(id) => {
                open(id);
                if (onNoteId) onNoteId(null);
                setNoteId(null);
                router.push("/write");
              }}
            />
          )}
        </div>
      )}
    </aside>
  );
}
