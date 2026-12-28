"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { NoteSaveQueue, type NotePatch, type SaveNote } from "@/lib/notesave";
import { draftJournal, setRecoveryWriterActive } from "@/lib/draftrecovery";
import { holdWork, releaseWork } from "@/lib/workguard";
import { newId } from "@/lib/id";
export type { NotePatch } from "@/lib/notesave";
type NoteBaseline = NotePatch & {
  id: string;
};
export function useNoteAutosave(save: SaveNote, note?: NoteBaseline | null) {
  const [, update] = useState(0);
  const mounted = useRef(false);
  const saveRef = useRef(save);
  saveRef.current = save;
  const noteRef = useRef(note);
  useLayoutEffect(() => {
    noteRef.current = note;
  }, [note]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queueRef = useRef<NoteSaveQueue | null>(null);
  if (!queueRef.current) {
    const writer = newId();
    queueRef.current = new NoteSaveQueue(
      writer,
      async (id, patch, expected) => {
        const result = await saveRef.current(id, patch, expected);
        // A keystroke can arrive before React commits the refreshed note. Compare
        // it with our acknowledged write, even if the previous props are still visible.
        if (result.ok && noteRef.current?.id === id) {
          noteRef.current = { ...noteRef.current, ...patch };
        }
        return result;
      },
      draftJournal,
      () => {
        if (mounted.current && queueRef.current?.size) holdWork(`autosave:${writer}`);
        else releaseWork(`autosave:${writer}`);
        if (mounted.current) update((version) => version + 1);
      },
    );
  }
  const queue = queueRef.current;
  const stopTimer = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  const flushPending = useCallback(() => {
    stopTimer();
    void queue.flushAll();
  }, [queue, stopTimer]);
  const flushOther = useCallback(
    (id: string) => {
      void queue.flushAll(id);
    },
    [queue],
  );
  const flushNote = useCallback(
    async (id: string) => {
      stopTimer();
      await queue.flush(id);
      if (queue.get(id))
        throw new Error("The note could not be saved. Check Recovery for your draft, then try again.");
    },
    [queue, stopTimer],
  );
  const queueSave = useCallback(
    (
      id: string,
      part: {
        restorePoint?: boolean;
        md?: string;
        wc?: number;
        title?: string;
        type_theme?: string | null;
      },
    ) => {
      void queue.flushAll(id);
      const patch: NotePatch = {};
      if (part.restorePoint) patch.restorePoint = true;
      if (part.title !== undefined) patch.title = part.title;
      if (part.md !== undefined) {
        patch.content_md = part.md;
        patch.word_count = part.wc ?? 0;
      }
      if (part.type_theme !== undefined) patch.type_theme = part.type_theme;
      const baseline = noteRef.current?.id === id ? noteRef.current : null;
      const persisted = queue.queue(
        id,
        patch,
        baseline
          ? {
              title: baseline.title,
              content_md: baseline.content_md,
              word_count: baseline.word_count,
              type_theme: baseline.type_theme,
            }
          : {},
      );
      stopTimer();
      timer.current = setTimeout(flushPending, 600);
      return persisted;
    },
    [queue, stopTimer, flushPending],
  );
  const markSaved = useCallback(() => update((version) => version + 1), []);
  const pendingPatch = useCallback((id: string) => queue.get(id)?.patch, [queue]);
  const retry = useCallback(() => {
    const id = noteRef.current?.id;
    if (id) void queue.retry(id);
  }, [queue]);
  useEffect(() => {
    mounted.current = true;
    setRecoveryWriterActive(queue.writer, true);
    const hidden = () => {
      if (document.visibilityState === "hidden") flushPending();
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", flushPending);
    return () => {
      mounted.current = false;
      setRecoveryWriterActive(queue.writer, false);
      releaseWork(`autosave:${queue.writer}`);
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", flushPending);
      flushPending();
    };
  }, [flushPending, queue]);
  const pending = note?.id ? queue.get(note.id) : undefined;
  return {
    saved: !pending,
    failed: Boolean(pending?.failed),
    recoveryUnavailable: Boolean(pending && queue.journalFailed),
    markSaved,
    queueSave,
    flushPending,
    flushNote,
    flushOther,
    retry,
    pendingPatch,
  };
}
