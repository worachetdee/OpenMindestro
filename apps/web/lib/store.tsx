"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { ImportResult } from "./vault";
import { useRouter } from "./router";
import { DB_CHANGED_EVENT, storageMode, type StorageMode } from "./db/client";
import {
  findByTitle,
  listCorpus,
  setTaskStatus,
  setWorkType,
  trashNote,
  type CorpusNote,
  type WorkType,
  type TaskStatus,
} from "./corpus";
import { serializeNoteWrite, type SaveNote } from "./notesave";
import { blankNote, createLocalNote, writeLocalNote } from "./local-write";

export type DbErrorKind = "open" | "read" | "write";
export type StoragePersistence = "persisted" | "best-effort" | "unsupported";
const activeKey = "om-active-note";
export function reopenAfterRestore() {
  // A blank draft selected before restore must not hide the restored notes.
  try {
    localStorage.removeItem(activeKey);
    localStorage.setItem("om-ready", "1");
  } catch {}
  location.replace("/write");
}
function remember(id: string | null) {
  try {
    localStorage.setItem(activeKey, id ?? "@draft");
  } catch {}
}
async function probePersistence(ask: boolean): Promise<StoragePersistence> {
  try {
    if (!navigator.storage?.persisted) return "unsupported";
    return (await navigator.storage.persisted()) || (ask && (await navigator.storage.persist?.()))
      ? "persisted"
      : "best-effort";
  } catch {
    return "unsupported";
  }
}

function useWorkspace() {
  const [ready, setReady] = useState(false),
    [setup, setSetup] = useState(true);
  const [mode, setMode] = useState<StorageMode | null>(null);
  const [persistence, setPersistence] = useState<StoragePersistence | null>(null);
  const [dbError, setError] = useState<string | null>(null),
    [dbErrorKind, setKind] = useState<DbErrorKind | null>(null);
  const [lastImport, setLastImport] = useState<ImportResult | null>(null);
  const [notes, setNotes] = useState<CorpusNote[]>([]);
  const [version, setVersion] = useState(0);
  const [query, setQuery] = useState("");
  const [activeId, setActive] = useState<string | null>(null);
  const [draft, setDraft] = useState<CorpusNote>(() => blankNote());
  const drafts = useRef(new Map<string, CorpusNote>());
  const readGeneration = useRef(0);
  const reportError = useCallback((kind: DbErrorKind, error: unknown) => {
    setError(error instanceof Error ? error.message : String(error));
    setKind(kind);
  }, []);
  const reportReadError = useCallback((err: unknown) => reportError("read", err), [reportError]);
  const clearError = useCallback(() => {
    setError(null);
    setKind(null);
  }, []);
  const recheckPersistence = useCallback(async () => setPersistence(await probePersistence(true)), []);
  const router = useRouter();
  const updateLinked = useCallback(
    (next: string | null) => {
      const here = new URL(location.href);
      const prev =
        here.pathname.match(/^\/(?:write|notes)\/([\w-]+)$/)?.[1] ?? here.searchParams.get("note");
      if (!prev || prev === next) return;
      if (next && /^[\w-]+$/.test(next)) router.push("/write/" + next);
      else router.replace("/write");
    },
    [router],
  );
  const open = useCallback(
    (id: string) => {
      setActive(id);
      remember(id);
      updateLinked(id);
    },
    [updateLinked],
  );
  const startDraft = useCallback(
    (folder: string | null = null) => {
      setDraft(blankNote(folder));
      setActive(null);
      remember(null);
      updateLinked(null);
    },
    [updateLinked],
  );
  const refresh = useCallback(async () => {
    const token = ++readGeneration.current;
    try {
      const current = await listCorpus("");
      if (token !== readGeneration.current) return;
      setNotes(current);
      setVersion((v) => v + 1);
    } catch (e) {
      reportReadError(e);
    }
  }, [reportReadError]);
  useEffect(() => {
    let live = true;
    (async () => {
      const backend = await storageMode();
      const records = await listCorpus("");
      if (!live) return;
      setMode(backend);
      setNotes(records);
      let selected: string | null = null,
        welcome = true;
      try {
        selected = localStorage.getItem(activeKey);
        welcome = !localStorage.getItem("om-ready");
      } catch {}
      const linked =
        location.pathname.match(/^\/(?:write|notes)\/([\w-]+)$/)?.[1] ||
        new URLSearchParams(location.search).get("note");
      if (linked) selected = linked;
      const selection =
        records.find((n) => n.id === selected) ?? (selected === "@draft" ? null : records[0]);
      if (selection) open(selection.id);
      setSetup(!records.length && welcome);
      setReady(true);
      setPersistence(await probePersistence(false));
    })().catch((error) => {
      if (live) reportError("open", error);
    });
    return () => {
      live = false;
    };
  }, [open, reportError]);
  useEffect(() => {
    if (!ready) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const changed = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void refresh(), 55);
    };
    const resume = () => {
      if (document.visibilityState === "visible") changed();
    };
    window.addEventListener(DB_CHANGED_EVENT, changed);
    window.addEventListener("pageshow", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(DB_CHANGED_EVENT, changed);
      window.removeEventListener("pageshow", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [ready, refresh]);

  const finishSetup = useCallback(() => {
    if (mode !== "memory")
      try {
        localStorage.setItem("om-ready", "1");
      } catch {}
    setSetup(false);
  }, [mode]);
  const beginNote = useCallback(
    (note: CorpusNote) => {
      drafts.current.set(note.id, note);
      // Reserve a different ID for the next blank view, including a deletion in another tab.
      setDraft(blankNote());
      open(note.id);
    },
    [open],
  );
  const save = useCallback<SaveNote>(
    (id, patch, expected) =>
      serializeNoteWrite(id, async () => {
        try {
          await writeLocalNote(id, patch, expected, drafts.current.get(id));
          drafts.current.delete(id);
          await refresh();
          return { ok: true };
        } catch (error) {
          const message = String(error).includes("precondition")
            ? "Another edit reached this note first. Your draft is available in Recovery."
            : String(error);
          reportError("write", message);
          return { ok: false, error: message };
        }
      }),
    [refresh, reportError],
  );
  const create = useCallback(
    async (title = "", md = "", type: WorkType = "note", folder: string | null = null) => {
      const id = await createLocalNote(title, md, type, folder);
      await refresh();
      open(id);
      return id;
    },
    [refresh, open],
  );
  const openByTitle = useCallback(
    async (title: string) => {
      const trimmed = title.trim();
      if (!trimmed) return;
      const match = await findByTitle(trimmed);
      if (match) open(match.id);
      else await create(trimmed);
    },
    [open, create],
  );
  const change = useCallback(
    async (fn: () => Promise<unknown>) => {
      try {
        await fn();
        await refresh();
      } catch (error) {
        reportError("write", error);
      }
    },
    [refresh, reportError],
  );
  const setType = useCallback(
    (id: string, type: WorkType) => change(() => setWorkType(id, type)),
    [change],
  );
  const setStatus = useCallback(
    (id: string, status: TaskStatus) => change(() => setTaskStatus(id, status)),
    [change],
  );
  const trash = useCallback(
    async (id: string) => {
      await change(async () => {
        await trashNote(id);
        if (activeId === id) startDraft();
      });
    },
    [activeId, startDraft, change],
  );
  const active = useMemo(
    () =>
      notes.find((n) => n.id === activeId) ?? (activeId ? drafts.current.get(activeId) : null) ?? null,
    [notes, activeId],
  );
  return {
    ready,
    setup,
    finishSetup,
    lastImport,
    setLastImport,
    dbError,
    dbErrorKind,
    reportReadError,
    reportError,
    clearError,
    mode,
    persistence,
    recheckPersistence,
    notes,
    version,
    query,
    setQuery,
    activeId,
    active,
    open,
    openByTitle,
    draft,
    beginNote,
    startDraft,
    create,
    save,
    setType,
    setStatus,
    trash,
    refresh,
  };
}
const Context = createContext<ReturnType<typeof useWorkspace> | null>(null);
export function CorpusProvider({ children }: { children: ReactNode }) {
  const state = useWorkspace();
  return <Context.Provider value={state}>{children}</Context.Provider>;
}
export function useCorpus() {
  const value = useContext(Context);
  if (!value) throw new Error("Missing workspace");
  return value;
}
