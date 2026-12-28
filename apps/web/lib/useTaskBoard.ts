"use client";
import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { CorpusNote } from "./corpus";
import { useCorpus } from "./store";
import {
  BOARD_CHANNEL,
  createBoardTask,
  emptyBoard,
  moveBoardTask,
  readTaskBoard,
  writeTaskColumns,
  type TaskColumn,
  type TaskBoard,
} from "./task-board";
function useBoardController() {
  const { ready: enabled } = useCorpus();
  const { refresh, version } = useCorpus();
  const [board, setBoard] = useState<TaskBoard | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const generation = useRef(0);
  const channel = useRef<BroadcastChannel | null>(null);
  const load = useCallback(async () => {
    const token = ++generation.current;
    if (!enabled) {
      setBoard(null);
      return;
    }
    try {
      const next = await readTaskBoard();
      if (token === generation.current)
        setBoard((previous) => {
          if (
            previous &&
            previous.raw === next.raw &&
            previous.positions.size === next.positions.size &&
            Array.from(previous.positions).every(([id, stage]) => next.positions.get(id) === stage)
          )
            return previous;
          return next;
        });
    } catch {
      if (token === generation.current) setFailed(true);
    }
  }, [enabled]);
  useEffect(() => {
    void load();
    return () => {
      generation.current++;
    };
  }, [load, version]);
  useEffect(() => {
    if (!enabled) return;
    const receive = () => {
      void refresh();
    };
    const visible = () => {
      if (document.visibilityState === "visible") receive();
    };
    const changes = typeof BroadcastChannel === "function" ? new BroadcastChannel(BOARD_CHANNEL) : null;
    channel.current = changes;
    changes?.addEventListener("message", receive);
    document.addEventListener("visibilitychange", visible);
    return () => {
      channel.current = null;
      changes?.close();
      document.removeEventListener("visibilitychange", visible);
    };
  }, [enabled, refresh]);
  const write = async (update: (snapshot: TaskBoard) => Promise<unknown>) => {
    if (!enabled || !board || lock.current) return false;
    lock.current = true;
    setSaving(true);
    setFailed(false);
    try {
      await update(board);
      channel.current?.postMessage("refresh");
      await Promise.all([refresh(), load()]);
      return true;
    } catch {
      setFailed(true);
      await Promise.all([refresh(), load()]);
      return false;
    } finally {
      lock.current = false;
      setSaving(false);
    }
  };
  return {
    board: enabled && board ? board : emptyBoard,
    ready: enabled && !!board,
    saving,
    failed: enabled && failed,
    retry: () => {
      setFailed(false);
      void load();
    },
    edit: (snapshot: TaskBoard, columns: TaskColumn[]) =>
      write(() => writeTaskColumns(snapshot, columns)),
    create: (title: string, target: string, folder: string | null) =>
      write((snapshot) => createBoardTask(snapshot, title, target, folder)),
    move: (note: CorpusNote, target: string) =>
      write(async (snapshot) => {
        await moveBoardTask(snapshot, note, target);
      }),
  };
}
const Board = createContext<ReturnType<typeof useBoardController> | null>(null);
const Layout = createContext(emptyBoard);
export function TaskBoardProvider({ children }: { children: ReactNode }) {
  const controller = useBoardController();
  return createElement(
    Board.Provider,
    { value: controller },
    createElement(Layout.Provider, { value: controller.board }, children),
  );
}
export function useTaskBoard() {
  const value = useContext(Board);
  if (!value) throw new Error("TaskBoardProvider is missing");
  return value;
}
export function useTaskColumn(id?: string | null) {
  const board = useContext(Layout);
  const stage = id && board.positions.get(id);
  return stage ? board.columns.find((column) => column.id === stage) : undefined;
}
export function useQuickTaskStatus() {
  const { setStatus } = useCorpus();
  const controller = useTaskBoard();
  return (note: CorpusNote, target: "open" | "done") => {
    if (controller.ready && controller.board.positions.has(note.id))
      return controller.move(note, target);
    return setStatus(note.id, target);
  };
}
