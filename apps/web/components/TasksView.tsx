"use client";
import { isTemplate } from "@/lib/templates";
import { useSurfacePath } from "@/lib/navface";
import { useDeadlineClock } from "@/lib/useDeadlineClock";
import { isTaskLate } from "@/lib/task-deadline";
import { BoardRow, PageColumn, TaskColumns, MoveTaskColumn } from "@/components/TaskColumns";
import { useTaskBoard } from "@/lib/useTaskBoard";
import { columnFor } from "@/lib/task-board";
import { TASK_BOARD } from "@/locales/task-board";
import { isComposingKey } from "@/lib/keyboard";
import { CompactActions } from "./CompactActions";
import { useCompact, useCreationProject } from "@/lib/compact";
import { useRouter } from "@/lib/router";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AppGate } from "@/components/AppGate";
import { ContextMenu, useNoteMenu } from "@/components/ContextMenu";
import { PixelIcon } from "@/components/PixelIcon";
import { Button } from "@/components/ui/Button";
import { WorkIcon } from "@/components/WorkIcon";
import { NoteDrawer } from "@/components/NoteDrawer";
import { NotesMindPage } from "@/components/NotesMindPage";
import { useDuoPosture, type DuoPosture } from "@/lib/duo";
import { MaterialFilterPopout, ScopePopout } from "@/components/ScopeFilterPopouts";
import { SortPopout } from "@/components/ui/SortPopout";
import { Popout } from "@/components/ui/Popout";
import { CARD } from "@/components/ui/cardStyles";
import { priorityFlagClass } from "@/components/TaskStrip";
import { TabPage } from "@/components/TabPage";
import { TabSearchControl } from "@/components/TabSearchControl";
import { TabControlGroup } from "@/components/ui/TabControlGroup";
import { listDeclaredFolders, type CorpusNote } from "@/lib/corpus";
import { formatDate, useDatetime } from "@/lib/datetime";
import { useLang, useT } from "@/lib/i18n";
import { useCorpus } from "@/lib/store";
import {
  focusChoices,
  inProject,
  readFocusMode,
  readFocusScope,
  writeFocusMode,
  writeFocusScope,
  type FocusMode,
  type FocusScope,
} from "@/lib/focus";
import { cmpBy, useSortSpec, type SortDir } from "@/lib/sort";
import { createTypedTemplateNote, type TypedNoteKind } from "@/lib/newnote";
import { snippet } from "@/lib/text";
import { timeAgoShort } from "@/lib/time";
import { BTN, MENU, SCROLL, TAB_CONTROL } from "@/lib/ui";
import { APPS } from "@/locales/apps";
import { MIND } from "@/locales/mind";
import { LAYER } from "@/lib/layers";
type BoardView = "board" | "list";
type BoardFilter = "all" | "tasks" | "goals";
const VIEW_KEY = "om-tasks-view";
const FOLD_KEY = "om-tasks-folded";
const FILTER_KEY = "om-tasks-filter";
const DRAWER_CONTENT_OVERLAP = 24;
const DRAWER_DIVIDER_WIDTH = 4;
const DRAWER_VISIBLE_OVERLAP = DRAWER_CONTENT_OVERLAP - DRAWER_DIVIDER_WIDTH;
const BOARD_FILTERS: readonly BoardFilter[] = ["all", "tasks", "goals"];
const BOARD_SORTS = ["due", "priority", "updated", "title"] as const;
const SORT_NATURAL = {
  due: "asc",
  priority: "desc",
  updated: "desc",
  title: "asc",
} as const;
const PRIORITY_RANK = { low: 1, medium: 2, high: 3 } as const;
const DESK_ONLY: readonly DuoPosture[] = ["desk"];
function floorInset(port: HTMLElement) {
  const shell = port.parentElement;
  if (!shell) return 0;
  return Math.max(0, -parseFloat(getComputedStyle(shell).marginBottom) || 0);
}
function TasksScrollPort({
  drawerSeated,
  drawerShown,
  board,
  children,
}: {
  drawerSeated: boolean;
  drawerShown: boolean;
  board: boolean;
  children: ReactNode;
}) {
  const portRef = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState({ visible: false, top: 0, height: 0 });
  useEffect(() => {
    const port = portRef.current;
    if (!port) return;
    const measure = () => {
      const { clientHeight, scrollHeight, scrollTop } = port;
      if (scrollHeight <= clientHeight || clientHeight <= 0) {
        setThumb({ visible: false, top: 0, height: 0 });
        return;
      }
      const track = clientHeight - floorInset(port);
      const height = Math.max(32, (track * clientHeight) / scrollHeight);
      const travel = track - height;
      const top = travel > 0 ? (scrollTop / Math.max(1, scrollHeight - clientHeight)) * travel : 0;
      setThumb({ visible: true, top, height });
    };
    measure();
    port.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(port);
    if (port.firstElementChild) observer.observe(port.firstElementChild);
    return () => {
      port.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, []);
  const startThumbDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const port = portRef.current;
    if (!port) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const startY = event.clientY;
    const startScroll = port.scrollTop;
    const travel = port.clientHeight - floorInset(port) - thumb.height;
    const scrollTravel = port.scrollHeight - port.clientHeight;
    const onMove = (move: PointerEvent) => {
      if (travel <= 0) return;
      port.scrollTop = startScroll + ((move.clientY - startY) / travel) * scrollTravel;
    };
    const onEnd = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
  };
  return (
    <div
      data-tasks-scroll-shell
      data-floor-bleed={board ? undefined : true}
      data-board-scroll={board || undefined}
      className={`ml-[calc(-1.5rem-var(--page-bleed-l,0px))] mr-[calc(-1.5rem-var(--page-bleed-r,0px))] ${SCROLL.viewportFade}`}
    >
      <div
        ref={portRef}
        id="tasks-scroll-port"
        data-tasks-scroll
        className={`scrollbar-hidden h-full min-h-0 ${board ? "overflow-hidden" : "overflow-y-auto"}`}
      >
        {children}
      </div>
      {!board && thumb.visible && (
        <div
          data-tasks-scroll-thumb
          role="scrollbar"
          aria-controls="tasks-scroll-port"
          aria-orientation="vertical"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(
            ((portRef.current?.scrollTop ?? 0) /
              Math.max(
                1,
                (portRef.current?.scrollHeight ?? 1) - (portRef.current?.clientHeight ?? 0),
              )) *
              100,
          )}
          onPointerDown={startThumbDrag}
          data-tasks-scroll-thumb-drawer={drawerShown ? "shown" : drawerSeated ? "leaving" : "closed"}
          className="absolute z-float w-1.5 touch-none rounded-full bg-line-strong transition-[right] duration-300 ease-out motion-reduce:transition-none"
          style={{
            top: thumb.top,
            right: `calc(${drawerShown ? DRAWER_VISIBLE_OVERLAP + 8 : 0}px + var(--page-bleed-r, 0px))`,
            height: thumb.height,
          }}
        />
      )}
    </div>
  );
}
function TasksBody() {
  const t = useT(APPS);
  const tm = useT(MIND);
  const lang = useLang();
  const dt = useDatetime();
  const router = useRouter();
  const {
    ready: corpusReady,
    notes,
    version,
    open,
    refresh,
    reportError,
    reportReadError,
  } = useCorpus();
  const now = useDeadlineClock();
  const columns = useTaskBoard();
  const { board } = columns;
  const tb = useT(TASK_BOARD);
  const [editingColumns, setEditingColumns] = useState(false);
  const [moveId, setMoveId] = useState<string | null>(null);
  const { active: compact } = useCompact();
  const posture = useDuoPosture();
  const [chosenView, setView] = useState<BoardView | null>(null);
  const view =
    chosenView ?? (compact && posture !== "book" && posture !== "open-land" ? "list" : "board");
  const surface = useSurfacePath();
  const [boardFilter, setBoardFilter] = useState<BoardFilter>(surface === "/goals" ? "goals" : "all");
  const [searchQuery, setSearchQuery] = useState("");
  const searchNeedle = searchQuery.trim().toLocaleLowerCase();
  const [folded, setFolded] = useState<Partial<Record<string, boolean>>>({});
  useEffect(() => {
    try {
      const stored = localStorage.getItem(VIEW_KEY);
      if (stored === "list" || stored === "board") setView(stored);
      const savedFilter = localStorage.getItem(FILTER_KEY);
      setBoardFilter(
        surface === "/goals"
          ? "goals"
          : BOARD_FILTERS.includes(savedFilter as BoardFilter)
            ? (savedFilter as BoardFilter)
            : "all",
      );
      const raw = localStorage.getItem(FOLD_KEY);
      if (raw) setFolded(JSON.parse(raw) as Record<string, boolean>);
    } catch {}
  }, [surface]);
  const pickView = (next: BoardView) => {
    setView(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {}
  };
  const pickFilter = (next: BoardFilter) => {
    setBoardFilter(next);
    if (surface === "/goals" && next !== "goals") router.replace("/tasks");
    try {
      localStorage.setItem(FILTER_KEY, next);
    } catch {}
  };
  const corpusNotes = useMemo(() => notes.filter((note) => !isTemplate(note.folder)), [notes]);
  const scopeGraph = useMemo(() => ({ notes: corpusNotes, edges: [], phantoms: [] }), [corpusNotes]);
  const [declaredFolders, setDeclaredFolders] = useState<string[]>([]);
  const [declaredFoldersReady, setDeclaredFoldersReady] = useState(false);
  const [scopeMode, setScopeMode] = useState<FocusMode>("expanded");
  const [liveScope, setLiveScope] = useState<FocusScope | null>(null);
  const [scopeReady, setScopeReady] = useState(false);
  useEffect(() => {
    let dead = false;
    void listDeclaredFolders()
      .then((folders) => {
        if (!dead) {
          setDeclaredFolders(folders);
          setDeclaredFoldersReady(true);
        }
      })
      .catch((error) => {
        if (!dead) {
          reportReadError(error);
          setDeclaredFolders([]);
          setDeclaredFoldersReady(true);
        }
      });
    return () => {
      dead = true;
    };
  }, [version, reportReadError]);
  const choices = useMemo(
    () => focusChoices(scopeGraph, declaredFolders),
    [scopeGraph, declaredFolders],
  );
  useEffect(() => {
    if (!corpusReady || !declaredFoldersReady) {
      setScopeReady(false);
      return;
    }
    const stored = readFocusScope();
    const selection =
      stored?.kind === "project"
        ? (choices.find((choice) => choice.folder === stored.folder)?.scope ?? null)
        : stored;
    setScopeMode(selection ? readFocusMode() : "expanded");
    setLiveScope(selection);
    setScopeReady(true);
  }, [corpusReady, declaredFoldersReady, choices]);
  const scopedNotes = useMemo(() => {
    if (!scopeReady || scopeMode === "expanded" || !liveScope) return corpusNotes;
    const primary = corpusNotes.filter((note) =>
      liveScope.kind === "loose" ? !note.folder : inProject(note.folder, liveScope.folder),
    );
    const ids = new Set(primary.map((note) => note.id));
    const goalIds = new Set(
      primary
        .filter((note) => note.kind === "task" && note.goal_id)
        .map((note) => note.goal_id as string),
    );
    return [
      ...primary,
      ...corpusNotes.filter((note) => goalIds.has(note.id) && note.is_goal === 1 && !ids.has(note.id)),
    ];
  }, [corpusNotes, liveScope, scopeMode, scopeReady]);
  const tasks = useMemo(
    () =>
      scopedNotes.filter(
        (note) =>
          note.kind === "task" &&
          (boardFilter === "all" ||
            (boardFilter === "goals" ? note.is_goal === 1 : note.is_goal !== 1)) &&
          (!searchNeedle ||
            note.title.toLocaleLowerCase().includes(searchNeedle) ||
            note.content_md.toLocaleLowerCase().includes(searchNeedle) ||
            (note.folder?.toLocaleLowerCase().includes(searchNeedle) ?? false) ||
            note.tags.some((tag) => tag.toLocaleLowerCase().includes(searchNeedle))),
      ),
    [scopedNotes, boardFilter, searchNeedle],
  );
  const scopeBtnRef = useRef<HTMLButtonElement>(null);
  const filterBtnRef = useRef<HTMLButtonElement>(null);
  const sortBtnRef = useRef<HTMLButtonElement>(null);
  const newBtnRef = useRef<HTMLButtonElement>(null);
  const [scopeOpen, setScopeOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [scopeAnchor, setScopeAnchor] = useState<DOMRect | null>(null);
  const [filterAnchor, setFilterAnchor] = useState<DOMRect | null>(null);
  const [sortAnchor, setSortAnchor] = useState<DOMRect | null>(null);
  const [newAnchor, setNewAnchor] = useState<DOMRect | null>(null);
  const scopeName =
    !scopeReady || scopeMode === "expanded" || !liveScope
      ? tm("focusExpanded")
      : liveScope.kind === "loose"
        ? tm("focusLoose")
        : liveScope.folder;
  const filterName =
    boardFilter === "goals"
      ? tm("filterGoals")
      : boardFilter === "tasks"
        ? tm("filterTasks")
        : tb("allWork");
  const toggleFold = (status: string) => {
    setFolded((cur) => {
      const next = { ...cur, [status]: !cur[status] };
      try {
        localStorage.setItem(FOLD_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };
  const {
    spec: sort,
    selectKey: selectSortKey,
    setDirection: setSortDirection,
  } = useSortSpec("om-sort-tasks", { key: "due", dir: "asc" }, SORT_NATURAL);
  const sortName = (key: string) =>
    key === "priority"
      ? t("sortPriority")
      : key === "updated"
        ? t("sortUpdated")
        : key === "title"
          ? t("sortTitle")
          : t("sortDue");
  const directionChoices: {
    dir: SortDir;
    label: string;
  }[] =
    sort.key === "title"
      ? [
          { dir: "asc", label: t("sortAZ") },
          { dir: "desc", label: t("sortZA") },
        ]
      : sort.key === "updated"
        ? [
            { dir: "desc", label: t("sortNewerFirst") },
            { dir: "asc", label: t("sortOlderFirst") },
          ]
        : sort.key === "priority"
          ? [
              { dir: "desc", label: t("sortHighFirst") },
              { dir: "asc", label: t("sortLowFirst") },
            ]
          : [
              { dir: "asc", label: t("sortSoonestFirst") },
              { dir: "desc", label: t("sortLatestFirst") },
            ];
  const directionName = directionChoices.find((choice) => choice.dir === sort.dir)?.label ?? "";
  const [landing, setLanding] = useState<ReadonlyMap<string, string>>(() => new Map());
  const lanes = useMemo(() => {
    const statusOf = (n: CorpusNote) => landing.get(n.id) ?? columnFor(n, board);
    const bySpec = (a: CorpusNote, b: CorpusNote) =>
      (sort.key === "due"
        ? cmpBy(a.due_at, b.due_at, sort.dir)
        : sort.key === "priority"
          ? cmpBy(
              a.priority ? PRIORITY_RANK[a.priority] : null,
              b.priority ? PRIORITY_RANK[b.priority] : null,
              sort.dir,
            )
          : sort.key === "title"
            ? cmpBy(a.title, b.title, sort.dir)
            : cmpBy(a.updated_at, b.updated_at, sort.dir)) || cmpBy(a.updated_at, b.updated_at, "desc");
    const grouped = new Map<string, CorpusNote[]>();
    let done = 0;
    const due: number[] = [];
    for (const task of [...tasks].sort(bySpec)) {
      const key = statusOf(task);
      const cards = grouped.get(key) ?? [];
      cards.push(task);
      grouped.set(key, cards);
      if (key === "done") done++;
      else if (task.due_at) due.push(task.due_at);
    }
    return { grouped, done, open: tasks.length - done, due };
  }, [tasks, sort, landing, board]);
  const overdue = lanes.due.filter((date) => isTaskLate(date, now)).length;
  const dueFace = useMemo(
    () => ({
      format: (d: Date) => formatDate(d, lang, dt.date, { year: false }),
    }),
    [lang, dt.date],
  );
  const goalTitleById = useMemo(() => {
    const m = new Map<string, string>();
    for (const n of notes) {
      if (n.is_goal === 1) m.set(n.id, n.title || "—");
    }
    return m;
  }, [notes]);
  const openNote = (id: string) => {
    open(id);
    router.push("/write");
  };
  const [drawerNoteId, setDrawerNoteId] = useState<string | null>(null);
  const drawerNote = drawerNoteId ? (notes.find((n) => n.id === drawerNoteId) ?? null) : null;
  const onDesk = posture === "desk";
  const [menu, setMenu] = useState<{
    x: number;
    y: number;
    note: CorpusNote;
  } | null>(null);
  const cardMenuItems = useNoteMenu(openNote);
  const [birthOpen, setBirthOpen] = useState<string | null>(null);
  const [birthTitle, setBirthTitle] = useState("");
  const birth = async () => {
    const title = birthTitle.trim();
    if (!birthOpen || !title || columns.saving) return;
    const folder = scopeMode === "focus" && liveScope?.kind === "project" ? liveScope.folder : null;
    if (await columns.create(title, birthOpen, folder)) {
      setBirthOpen(null);
      setBirthTitle("");
    }
  };
  useCreationProject(scopeMode === "focus" && liveScope?.kind === "project" ? liveScope.folder : null);
  const startTypedWork = async (kind: TypedNoteKind) => {
    if (!scopeReady) return;
    setNewOpen(false);
    router.push("/write");
    try {
      const folder = scopeMode === "focus" && liveScope?.kind === "project" ? liveScope.folder : null;
      const id = await createTypedTemplateNote(kind, lang, folder);
      await refresh();
      open(id);
    } catch (error) {
      reportError("write", error);
    }
  };
  const [drag, setDrag] = useState<{
    id: string;
    overLane: string | null;
  } | null>(null);
  const pressRef = useRef<{
    id: string;
    el: HTMLElement;
    x0: number;
    y0: number;
    grabX: number;
    grabY: number;
    width: number;
    height: number;
    face: BoardView;
    moved: boolean;
    touch: boolean;
    armed: boolean;
    held: boolean;
    x: number;
    y: number;
  } | null>(null);
  const holdRef = useRef<{
    timer: ReturnType<typeof setTimeout>;
    el: HTMLElement;
    block: (te: TouchEvent) => void;
  } | null>(null);
  const clearHold = () => {
    const hold = holdRef.current;
    if (!hold) return;
    clearTimeout(hold.timer);
    hold.el.removeEventListener("touchmove", hold.block);
    holdRef.current = null;
  };
  const HOLD_MS = 300;
  const SCROLL_SLOP = 8;
  const ghostRef = useRef<HTMLElement | null>(null);
  const clearDragGhost = (settle = false) => {
    const ghost = ghostRef.current;
    ghostRef.current = null;
    if (!ghost) return;
    const face = ghost.firstElementChild as HTMLElement | null;
    if (!settle || !face || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      ghost.remove();
      return;
    }
    ghost.removeAttribute("data-tasks-drag-ghost");
    face.style.transform = "scale(1)";
    face.style.boxShadow = "none";
    face.style.opacity = "0";
    setTimeout(() => ghost.remove(), 160);
  };
  const moveDragGhost = (press: NonNullable<typeof pressRef.current>, x: number, y: number) => {
    const ghost = ghostRef.current;
    if (!ghost) return;
    ghost.style.transform = `translate3d(${Math.round(x - press.grabX)}px, ${Math.round(y - press.grabY)}px, 0)`;
  };
  const showDragGhost = (press: NonNullable<typeof pressRef.current>, x: number, y: number) => {
    clearDragGhost();
    const ghost = document.createElement("div");
    ghost.setAttribute("data-tasks-drag-ghost", press.face);
    ghost.setAttribute("data-snow-source", press.id);
    ghost.setAttribute("aria-hidden", "true");
    ghost.setAttribute("inert", "");
    ghost.style.position = "fixed";
    ghost.style.inset = "0 auto auto 0";
    ghost.style.width = `${press.width}px`;
    ghost.style.height = `${press.height}px`;
    ghost.style.pointerEvents = "none";
    ghost.style.zIndex = String(LAYER.cursor);
    ghost.style.willChange = "transform";
    const face = press.el.cloneNode(true) as HTMLElement;
    face.removeAttribute("data-tasks-card");
    face.removeAttribute("data-note-anchor");
    face.tabIndex = -1;
    face.style.width = "100%";
    face.style.height = "100%";
    face.style.margin = "0";
    face.style.opacity = "0.96";
    face.style.backgroundColor = "var(--surface)";
    face.style.transformOrigin = `${press.grabX}px ${press.grabY}px`;
    face.style.transition =
      "transform 180ms cubic-bezier(0.2, 0.9, 0.3, 1.2), box-shadow 180ms ease-out, opacity 140ms ease-out";
    ghost.appendChild(face);
    document.body.appendChild(ghost);
    ghostRef.current = ghost;
    moveDragGhost(press, x, y);
    requestAnimationFrame(() => {
      face.style.transform = "scale(1.04)";
      face.style.boxShadow = "0 14px 32px -8px rgb(0 0 0 / 0.28), 0 3px 8px rgb(0 0 0 / 0.12)";
    });
  };
  useEffect(() => clearDragGhost, []);
  const walkRef = useRef<number | null>(null);
  const stopEdgeWalk = () => {
    if (walkRef.current !== null) cancelAnimationFrame(walkRef.current);
    walkRef.current = null;
  };
  const edgeWalk = () => {
    const press = pressRef.current;
    if (!press?.moved) {
      walkRef.current = null;
      return;
    }
    const depth = (into: number, zone: number) => (into < zone ? Math.min(1, (zone - into) / zone) : 0);
    let walked = false;
    const under = document.elementFromPoint(press.x, press.y)?.closest("[data-tasks-lane]");
    const scroller =
      under?.querySelector("[data-column-scroll]") ??
      document.querySelector("[data-tasks-scroll-shell]:not([data-board-scroll]) [data-tasks-scroll]");
    if (scroller) {
      const box = scroller.getBoundingClientRect();
      const down = depth(box.bottom - press.y, 70);
      const up = depth(press.y - box.top, 70);
      if (down || up) {
        scroller.scrollTop += Math.round((down - up) * 14);
        walked = true;
      }
    }
    const row = document.querySelector("[data-tasks-lanes]");
    if (row) {
      const box = row.getBoundingClientRect();
      const right = depth(box.right - press.x, 56);
      const left = depth(press.x - box.left, 56);
      if (right || left) {
        row.scrollLeft += Math.round((right - left) * 16);
        walked = true;
      }
    }
    if (walked) {
      const overLane = laneAt(press.x, press.y);
      setDrag((prev) =>
        prev && prev.id === press.id && prev.overLane !== overLane ? { id: press.id, overLane } : prev,
      );
    }
    walkRef.current = requestAnimationFrame(edgeWalk);
  };
  const startEdgeWalk = () => {
    if (walkRef.current === null) walkRef.current = requestAnimationFrame(edgeWalk);
  };
  useEffect(() => stopEdgeWalk, []);
  const laneAt = (x: number, y: number): string | null => {
    const el = document.elementFromPoint(x, y);
    const lane = el?.closest("[data-tasks-lane]");
    const val = lane?.getAttribute("data-tasks-lane");
    return val && (val === "open" || val === "done" || board.columns.some((c) => c.id === val))
      ? val
      : null;
  };
  const onCardPointerDown = (event: React.PointerEvent, note: CorpusNote) => {
    if (event.button !== 0) return;
    const el = event.currentTarget as HTMLElement;
    const rect = el.getBoundingClientRect();
    const touch = event.pointerType === "touch";
    pressRef.current = {
      id: note.id,
      el,
      x0: event.clientX,
      y0: event.clientY,
      grabX: event.clientX - rect.left,
      grabY: event.clientY - rect.top,
      width: rect.width,
      height: rect.height,
      face: view,
      moved: false,
      touch,
      armed: !touch,
      held: false,
      x: event.clientX,
      y: event.clientY,
    };
    if (!touch) {
      el.setPointerCapture(event.pointerId);
      return;
    }
    const pointerId = event.pointerId;
    const block = (te: TouchEvent) => {
      if (pressRef.current?.armed) te.preventDefault();
    };
    el.addEventListener("touchmove", block, { passive: false });
    holdRef.current = {
      el,
      block,
      timer: setTimeout(() => {
        const press = pressRef.current;
        if (!press || press.id !== note.id || press.moved) return;
        press.armed = true;
        press.moved = true;
        press.held = true;
        try {
          el.setPointerCapture(pointerId);
        } catch {}
        showDragGhost(press, press.x0, press.y0);
        startEdgeWalk();
        setDrag({
          id: press.id,
          overLane: laneAt(press.x0, press.y0),
        });
      }, HOLD_MS),
    };
  };
  const onCardPointerMove = (event: React.PointerEvent) => {
    const press = pressRef.current;
    if (!press) return;
    if (press.touch && !press.armed) {
      if (Math.hypot(event.clientX - press.x0, event.clientY - press.y0) > SCROLL_SLOP) {
        clearHold();
        pressRef.current = null;
      }
      return;
    }
    if (!press.moved && Math.hypot(event.clientX - press.x0, event.clientY - press.y0) < 4) {
      return;
    }
    press.x = event.clientX;
    press.y = event.clientY;
    if (press.held && Math.hypot(event.clientX - press.x0, event.clientY - press.y0) > SCROLL_SLOP) {
      press.held = false;
    }
    if (!press.moved) {
      press.moved = true;
      showDragGhost(press, event.clientX, event.clientY);
      startEdgeWalk();
    } else {
      moveDragGhost(press, event.clientX, event.clientY);
    }
    setDrag({
      id: press.id,
      overLane: laneAt(event.clientX, event.clientY),
    });
  };
  const blockNativeCardDrag = (event: React.DragEvent<HTMLElement>) => {
    event.preventDefault();
  };
  const onCardPointerCancel = () => {
    clearHold();
    stopEdgeWalk();
    clearDragGhost();
    pressRef.current = null;
    setDrag(null);
  };
  const onCardPointerUp = (event: React.PointerEvent, note: CorpusNote) => {
    clearHold();
    stopEdgeWalk();
    const press = pressRef.current;
    pressRef.current = null;
    setDrag(null);
    clearDragGhost(Boolean(press?.moved));
    if (!press || press.id !== note.id) return;
    if (!press.moved) {
      setDrawerNoteId(note.id);
      return;
    }
    if (press.held) {
      setMenu({ x: event.clientX, y: event.clientY, note });
      return;
    }
    const lane = laneAt(event.clientX, event.clientY);
    if (lane) void move(note, lane);
  };
  const move = async (note: CorpusNote, lane: string) => {
    if (!columns.ready || columns.saving || lane === columnFor(note, board)) return false;
    setLanding((prev) => new Map(prev).set(note.id, lane));
    try {
      return await columns.move(note, lane);
    } finally {
      setLanding((prev) => {
        const next = new Map(prev);
        next.delete(note.id);
        return next;
      });
    }
  };
  const laneMeta = [
    { id: "open", title: t("laneOpen") },
    ...board.columns,
    { id: "done", title: t("laneDone") },
  ].map((lane) => ({ ...lane, cards: lanes.grouped.get(lane.id) ?? [] }));
  const moving = moveId ? tasks.find((note) => note.id === moveId) : null;
  const laneTitle = (lane: { id: string; title: string }) => (
    <span
      data-column-title={lane.id}
      title={lane.title}
      className={`min-w-0 truncate text-sm font-semibold ${lane.id === "done" ? "text-done" : "text-ink"}`}
    >
      {lane.title}
    </span>
  );
  const birthDoor = (id: string) => (
    <button
      type="button"
      data-tasks-birth
      data-column-add-task={id}
      aria-label={t("birthTitle")}
      title={t("birthTitle")}
      aria-expanded={birthOpen === id}
      disabled={columns.saving || !columns.ready}
      onClick={() => {
        setBirthOpen((current) => (current === id ? null : id));
        if (folded[id]) toggleFold(id);
      }}
      className="inline-flex h-7 min-w-7 items-center justify-center rounded-corner-sm text-ink-2 hover:bg-spot hover:text-ink"
    >
      <PixelIcon name="write" size={13} />
    </button>
  );
  const birthInput = (
    <input
      type="text"
      data-tasks-birth-input
      aria-label={t("birthPlaceholder")}
      disabled={columns.saving}
      autoFocus
      value={birthTitle}
      onChange={(e) => setBirthTitle(e.target.value)}
      onKeyDown={(e) => {
        if (isComposingKey(e.nativeEvent)) return;
        if (e.key === "Enter") {
          e.preventDefault();
          void birth();
        }
        if (e.key === "Escape") {
          e.stopPropagation();
          setBirthOpen(null);
          setBirthTitle("");
        }
      }}
      placeholder={t("birthPlaceholder")}
      className="w-full rounded-corner-sm border border-line-strong bg-surface px-2 py-1 text-sm text-ink outline-none placeholder:text-ink-2 focus:border-ink"
    />
  );
  const workItem = (note: CorpusNote, face: ReactNode) =>
    !board.columns.length ? (
      face
    ) : (
      <div key={note.id} data-column-item className="group relative min-w-0 shrink-0">
        {face}
        <button
          type="button"
          data-task-move={note.id}
          className="absolute right-1 top-1 inline-flex size-7 items-center justify-center rounded-corner-sm text-ink-2 hover:bg-spot hover:text-ink"
          aria-label={tb("move") + " · " + note.title}
          title={tb("move")}
          aria-haspopup="dialog"
          disabled={columns.saving}
          onClick={() => setMoveId(note.id)}
        >
          <PixelIcon name="more" size={15} />
        </button>
      </div>
    );
  const cardButton = (note: CorpusNote, done: boolean) => {
    const late = !done && isTaskLate(note.due_at, now);
    const body = snippet(note.content_md);
    return (
      <button
        key={note.id}
        type="button"
        data-tasks-card={note.title}
        onClick={(event) => {
          if (event.detail === 0) setDrawerNoteId(note.id);
        }}
        onKeyDown={(event) => {
          if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
          event.preventDefault();
          const box = event.currentTarget.getBoundingClientRect();
          setMenu({ x: box.left + 16, y: box.top + 12, note });
        }}
        data-note-anchor={note.id}
        draggable={false}
        onDragStart={blockNativeCardDrag}
        onPointerDown={(e) => onCardPointerDown(e, note)}
        onPointerMove={onCardPointerMove}
        onPointerUp={(e) => onCardPointerUp(e, note)}
        onPointerCancel={onCardPointerCancel}
        onContextMenu={(event) => {
          event.preventDefault();
          if (pressRef.current?.touch) return;
          setMenu({ x: event.clientX, y: event.clientY, note });
        }}
        className={`select-none [-webkit-user-drag:none] [touch-action:manipulation] ${CARD.work} ${CARD.interactive} p-2.5 ${drag?.id === note.id ? "opacity-40" : ""}`}
      >
        <span
          className={`block truncate text-sm font-medium ${done ? "text-ink-2 line-through" : "text-ink"}`}
        >
          {note.title || "—"}
        </span>
        {body && <span className="mt-0.5 line-clamp-2 block text-xs text-ink-2">{body}</span>}
        <span className="mt-1.5 flex items-center gap-2 text-3xs text-ink-2">
          {note.priority && (
            <span data-tasks-priority={note.priority} className={priorityFlagClass(note.priority)}>
              ⚑
            </span>
          )}
          {note.due_at !== null && (
            <span
              data-tasks-due
              className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap ${late ? "text-flag" : ""}`}
            >
              <PixelIcon name="event" size={11} />
              {dueFace.format(new Date(note.due_at))}
            </span>
          )}
          {note.goal_id && goalTitleById.has(note.goal_id) && (
            <span data-tasks-goal className="inline-flex min-w-0 items-center gap-1">
              <PixelIcon name="goal" size={11} />
              <span className="truncate">{goalTitleById.get(note.goal_id)}</span>
            </span>
          )}
          {note.folder && (
            <span className="inline-flex min-w-0 items-center gap-1">
              <PixelIcon name="project" size={11} />
              <span className="truncate">{note.folder}</span>
            </span>
          )}
          <span className="flex-1" />
          <span>{timeAgoShort(note.updated_at)}</span>
        </span>
      </button>
    );
  };
  const rowButton = (note: CorpusNote, done: boolean, tight: boolean) => {
    const late = !done && isTaskLate(note.due_at, now);
    return (
      <button
        key={note.id}
        type="button"
        data-tasks-card={note.title}
        onClick={(event) => {
          if (event.detail === 0) setDrawerNoteId(note.id);
        }}
        onKeyDown={(event) => {
          if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
          event.preventDefault();
          const box = event.currentTarget.getBoundingClientRect();
          setMenu({ x: box.left + 16, y: box.top + 12, note });
        }}
        data-note-anchor={note.id}
        draggable={false}
        onDragStart={blockNativeCardDrag}
        onPointerDown={(e) => onCardPointerDown(e, note)}
        onPointerMove={onCardPointerMove}
        onPointerUp={(e) => onCardPointerUp(e, note)}
        onPointerCancel={onCardPointerCancel}
        onContextMenu={(event) => {
          event.preventDefault();
          if (pressRef.current?.touch) return;
          setMenu({ x: event.clientX, y: event.clientY, note });
        }}
        className={`flex h-9 w-full select-none [-webkit-user-drag:none] [touch-action:manipulation] items-center gap-2 rounded-corner px-2 text-left hover:bg-spot ${drag?.id === note.id ? "opacity-40" : ""}`}
      >
        <WorkIcon goal={note.is_goal === 1} noteId={note.id} status={note.task_status} />
        <span
          className={`min-w-0 flex-1 truncate text-sm ${done ? "text-ink-2 line-through" : "text-ink"}`}
        >
          {note.title || "—"}
        </span>
        {note.priority && (
          <span
            data-tasks-priority={note.priority}
            className={`shrink-0 text-3xs ${priorityFlagClass(note.priority)}`}
          >
            ⚑
          </span>
        )}
        {note.due_at !== null && (
          <span
            data-tasks-due
            className={`inline-flex shrink-0 items-center gap-1 text-3xs ${late ? "text-flag" : "text-ink-2"}`}
          >
            <PixelIcon name="event" size={11} />
            {dueFace.format(new Date(note.due_at))}
          </span>
        )}
        {!tight && note.goal_id && goalTitleById.has(note.goal_id) && (
          <span data-tasks-goal className="inline-flex shrink-0 items-center gap-1 text-3xs text-ink-2">
            <PixelIcon name="goal" size={11} />
            {goalTitleById.get(note.goal_id)}
          </span>
        )}
        {!tight && note.folder && (
          <span className="inline-flex shrink-0 items-center gap-1 text-3xs text-ink-2">
            <PixelIcon name="project" size={11} />
            {note.folder}
          </span>
        )}
        <span className="shrink-0 text-3xs text-ink-2">{timeAgoShort(note.updated_at)}</span>
      </button>
    );
  };
  return (
    <>
      <NoteDrawer
        note={onDesk ? null : drawerNote}
        onClose={() => setDrawerNoteId(null)}
        onOpenInEditor={openNote}
        onOpenNote={setDrawerNoteId}
        mode="editor"
        hook="data-tasks-preview"
        widthKey="om-tasks-preview-w"
        contentFloor={320}
        contentOverlap={DRAWER_CONTENT_OVERLAP}
      >
        {(contentRoom, drawerView) => {
          const drawerSeated = drawerView.paneFits;
          const drawerOverlapShown = drawerSeated && drawerView.shown;
          const tight = contentRoom !== null && contentRoom < 560;
          return (
            <>
              <TabPage
                title={t("tasks")}
                headerEndInset={drawerOverlapShown ? DRAWER_VISIBLE_OVERLAP : 0}
                meta={
                  <>
                    <span data-tasks-counts className="text-xs text-ink-2">
                      {lanes.open} {t("laneOpen")} · {lanes.done} {t("laneDone")}
                    </span>
                    {overdue > 0 && (
                      <span data-tasks-overdue className="text-xs text-flag">
                        {overdue} ⚑
                      </span>
                    )}
                  </>
                }
                controls={
                  <>
                    <span className="flex-1" />
                    <CompactActions />
                    <Button
                      ref={newBtnRef}
                      size="large"
                      variant="primary"
                      icon="write"
                      trailingIcon="chevronDown"
                      data-tasks-new
                      aria-haspopup="menu"
                      aria-expanded={newOpen}
                      disabled={!scopeReady}
                      onClick={() => {
                        if (!scopeReady) return;
                        setScopeOpen(false);
                        setFilterOpen(false);
                        setSortOpen(false);
                        const rect = newBtnRef.current?.getBoundingClientRect();
                        if (rect) setNewAnchor(rect);
                        setNewOpen((open) => !open);
                      }}
                      className="aria-expanded:bg-spot aria-expanded:text-ink"
                    >
                      {tm("createNew")}
                    </Button>
                    <div data-tab-secondary-row="tasks" className={TAB_CONTROL.secondaryRow}>
                      <div data-tab-control-cluster="tasks" className={TAB_CONTROL.contextLeft}>
                        <TabControlGroup data-tasks-tool-group>
                          <button
                            ref={scopeBtnRef}
                            type="button"
                            data-tasks-scope
                            data-tasks-scope-now={
                              scopeReady
                                ? scopeMode === "expanded"
                                  ? "all"
                                  : liveScope?.kind === "loose"
                                    ? "loose"
                                    : liveScope?.folder
                                : undefined
                            }
                            aria-expanded={scopeOpen}
                            aria-label={tm("focusPick") + " · " + scopeName}
                            title={tm("focusPick") + " · " + scopeName}
                            onClick={() => {
                              setFilterOpen(false);
                              setSortOpen(false);
                              setNewOpen(false);
                              const rect = scopeBtnRef.current?.getBoundingClientRect();
                              if (rect) setScopeAnchor(rect);
                              setScopeOpen((open) => !open);
                            }}
                            className={`${TAB_CONTROL.segment} max-w-40 aria-expanded:bg-spot`}
                          >
                            <PixelIcon name="project" size={12} />
                            <span className="truncate">{scopeName}</span>
                          </button>
                          <button
                            ref={filterBtnRef}
                            type="button"
                            data-tasks-filter
                            data-tasks-filter-now={boardFilter}
                            aria-label={t("filterWork") + " · " + filterName}
                            aria-expanded={filterOpen}
                            title={`${t("filterWork")}: ${filterName}`}
                            onClick={() => {
                              setScopeOpen(false);
                              setSortOpen(false);
                              setNewOpen(false);
                              const rect = filterBtnRef.current?.getBoundingClientRect();
                              if (rect) setFilterAnchor(rect);
                              setFilterOpen((open) => !open);
                            }}
                            className={`${TAB_CONTROL.segment} max-w-32 aria-expanded:bg-spot`}
                          >
                            <PixelIcon name="filter" size={12} />
                            <span className="truncate max-md:hidden">{filterName}</span>
                          </button>
                          <button
                            ref={sortBtnRef}
                            aria-label={[t("sortBy"), sortName(sort.key), directionName].join(" · ")}
                            type="button"
                            data-tasks-sort
                            data-tasks-sort-now={sort.key}
                            data-tasks-sort-dir={sort.dir}
                            aria-expanded={sortOpen}
                            title={`${t("sortBy")}: ${sortName(sort.key)}, ${directionName}`}
                            onClick={() => {
                              setScopeOpen(false);
                              setFilterOpen(false);
                              setNewOpen(false);
                              const rect = sortBtnRef.current?.getBoundingClientRect();
                              if (rect) setSortAnchor(rect);
                              setSortOpen((open) => !open);
                            }}
                            className={`${TAB_CONTROL.segment} max-w-48 aria-expanded:bg-spot`}
                          >
                            <PixelIcon name="sort" size={12} />
                            <span className="truncate">{sortName(sort.key)}</span>
                            <span className="truncate text-ink-2 max-lg:hidden">· {directionName}</span>
                          </button>
                          <span aria-hidden className={TAB_CONTROL.groupSeparator} />
                          <TabSearchControl
                            surface="tasks"
                            value={searchQuery}
                            label={t("searchWork")}
                            clearLabel={t("clearSearch")}
                            enabled={!scopeOpen && !filterOpen && !sortOpen && !newOpen}
                            onChange={setSearchQuery}
                            onOpen={() => {
                              setScopeOpen(false);
                              setFilterOpen(false);
                              setSortOpen(false);
                              setNewOpen(false);
                            }}
                          />
                        </TabControlGroup>
                      </div>
                      <div
                        data-board-controls
                        className="flex shrink-0 items-center justify-end gap-1.5"
                      >
                        {columns.ready && (
                          <Button
                            data-columns-open
                            size="small"
                            variant="quiet"
                            icon="settings"
                            aria-label={tb("title")}
                            title={tb("title")}
                            aria-haspopup="dialog"
                            onClick={() => setEditingColumns(true)}
                          >
                            <span className={TAB_CONTROL.floorYieldLabel}>{tb("columns")}</span>
                          </Button>
                        )}
                        <div data-tasks-view-group className={TAB_CONTROL.displayRight}>
                          {(
                            [
                              { key: "board", msg: "viewBoard" },
                              { key: "list", msg: "viewList" },
                            ] as const
                          ).map((face) => (
                            <Button
                              key={face.key}
                              size={TAB_CONTROL.displayChoiceSize}
                              variant="choice"
                              selected={view === face.key}
                              icon={face.key === "board" ? "kanban" : "listBox"}
                              data-tasks-view-pick={face.key}
                              aria-label={t(face.msg)}
                              title={t(face.msg)}
                              onClick={() => pickView(face.key)}
                            >
                              <span className={TAB_CONTROL.floorYieldLabel}>{t(face.msg)}</span>
                            </Button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </>
                }
              >
                {columns.failed && !editingColumns && !moving && (
                  <div role="alert" className="flex shrink-0 items-center gap-2 text-xs text-flag">
                    {tb("failed")}
                    <Button size="small" variant="quiet" onClick={columns.retry}>
                      {tb("retry")}
                    </Button>
                  </div>
                )}
                <TasksScrollPort
                  drawerSeated={drawerSeated}
                  drawerShown={drawerOverlapShown}
                  board={view === "board"}
                >
                  <div className="pb-6 pl-[calc(1.5rem+var(--page-bleed-l,0px))] pr-[calc(1.5rem+var(--page-bleed-r,0px))]">
                    {tasks.length === 0 && !birthOpen ? (
                      <p className="mt-8 text-sm text-ink-2">
                        {scopeMode === "expanded" && boardFilter === "all" && !searchNeedle
                          ? t("emptyBoard")
                          : t("emptyFiltered")}
                      </p>
                    ) : null}
                    {view === "board" ? (
                      <BoardRow
                        layout={board.raw}
                        data-column-dragging={drag ? true : undefined}
                        data-tasks-drawer-edge={drawerOverlapShown ? "overlap" : "inset"}
                        className={`ml-[calc(-1.5rem-var(--page-bleed-l,0px))] mr-[calc(-1.5rem-var(--page-bleed-r,0px))] mt-4 flex snap-x snap-mandatory scroll-pl-[var(--page-bleed-l,0px)] scroll-pr-[var(--page-bleed-r,0px)] gap-3 overflow-x-auto pb-2 pl-[calc(1.5rem+var(--page-bleed-l,0px))] transition-[padding-right] duration-300 ease-out motion-reduce:transition-none md:snap-none ${
                          drawerOverlapShown ? "pr-0" : "pr-[calc(1.5rem+var(--page-bleed-r,0px))]"
                        }`}
                      >
                        {laneMeta.map((lane) => {
                          const isOver = drag?.overLane === lane.id;
                          return (
                            <div
                              key={lane.id}
                              data-tasks-lane={lane.id}
                              className={`flex min-h-0 min-w-[calc(var(--page-w,100vw)-3rem)] flex-1 snap-center flex-col rounded-corner md:min-w-60 md:snap-align-none ${isOver ? "bg-spot" : ""}`}
                            >
                              <div
                                data-column-header
                                className="flex h-8 shrink-0 items-center gap-2 px-1"
                              >
                                <PageColumn />
                                {laneTitle(lane)}
                                <span className="text-2xs text-ink-2">{lane.cards.length}</span>
                                <span className="flex-1" />
                                {lane.id !== "done" && boardFilter !== "goals" && birthDoor(lane.id)}
                                <PageColumn forward />
                              </div>
                              <div className="mx-1 mb-1.5 border-b border-line" />
                              {lane.id === birthOpen && (
                                <div className="mb-1.5 px-0.5">{birthInput}</div>
                              )}
                              <div
                                data-column-scroll={lane.id}
                                tabIndex={0}
                                role="region"
                                aria-label={lane.title}
                                className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-x-hidden overflow-y-auto overscroll-y-contain pb-4 focus-visible:outline-1 focus-visible:outline-ink"
                              >
                                {lane.cards.map((note) =>
                                  workItem(note, cardButton(note, lane.id === "done")),
                                )}
                                {lane.cards.length === 0 && (
                                  <div
                                    aria-hidden
                                    className="rounded-corner border border-dashed border-line p-4"
                                  />
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </BoardRow>
                    ) : (
                      <div data-tasks-list className="mt-4 flex flex-col gap-5">
                        {laneMeta.map((lane) => {
                          const isOver = drag?.overLane === lane.id;
                          const shut = Boolean(folded[lane.id]);
                          return (
                            <div
                              key={lane.id}
                              data-tasks-section={lane.id}
                              data-tasks-lane={lane.id}
                              className={`rounded-corner ${isOver ? "bg-spot" : ""}`}
                            >
                              <div className="flex items-center gap-2 px-1 py-1">
                                <button
                                  type="button"
                                  data-tasks-fold={lane.id}
                                  aria-expanded={!shut}
                                  onClick={() => toggleFold(lane.id)}
                                  className="inline-flex h-7 min-w-0 items-center gap-2 rounded-corner-sm px-1.5 hover:bg-spot"
                                >
                                  <span
                                    className={`inline-flex text-ink-2 transition-transform motion-reduce:transition-none ${shut ? "" : "rotate-90"}`}
                                  >
                                    <PixelIcon name="chevronRight" size={12} />
                                  </span>
                                  {laneTitle(lane)}
                                  <span className="text-2xs text-ink-2">{lane.cards.length}</span>
                                </button>
                                <span className="flex-1" />
                                {lane.id !== "done" && boardFilter !== "goals" && birthDoor(lane.id)}
                              </div>
                              <div className="mx-1 border-b border-line" />
                              {lane.id === birthOpen && !shut && (
                                <div className="px-1 pt-1.5">{birthInput}</div>
                              )}
                              {!shut && (
                                <div className="pt-1">
                                  {lane.cards.map((note) =>
                                    workItem(note, rowButton(note, lane.id === "done", tight)),
                                  )}
                                  {lane.cards.length === 0 && (
                                    <div
                                      aria-hidden
                                      className="mx-1 my-1 rounded-corner border border-dashed border-line p-3"
                                    />
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </TasksScrollPort>
              </TabPage>
              {newOpen && newAnchor && (
                <Popout
                  anchor={newAnchor}
                  align="right"
                  width="w-44"
                  onClose={() => setNewOpen(false)}
                  hook={{ "data-tasks-new-menu": "" }}
                >
                  <div role="menu" className={MENU.group}>
                    <button
                      type="button"
                      role="menuitem"
                      data-tasks-new-task
                      onClick={() => void startTypedWork("task")}
                      className={`${BTN.actionRow} flex items-center gap-2 text-xs text-ink`}
                    >
                      <PixelIcon name="task" size={12} />
                      <span className="min-w-0 flex-1 truncate">{tm("createTask")}</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      data-tasks-new-goal
                      onClick={() => void startTypedWork("goal")}
                      className={`${BTN.actionRow} flex items-center gap-2 text-xs text-ink`}
                    >
                      <PixelIcon name="goal" size={12} />
                      <span className="min-w-0 flex-1 truncate">{tm("createGoal")}</span>
                    </button>
                  </div>
                </Popout>
              )}
              {scopeOpen && scopeAnchor && (
                <ScopePopout
                  anchor={scopeAnchor}
                  expanded={scopeMode === "expanded"}
                  scope={liveScope}
                  choices={choices}
                  surface="tasks"
                  onExpanded={() => {
                    writeFocusMode("expanded");
                    setScopeMode("expanded");
                    setScopeOpen(false);
                  }}
                  onPick={(scope) => {
                    writeFocusScope(scope);
                    writeFocusMode("focus");
                    setLiveScope(scope);
                    setScopeMode("focus");
                    setScopeOpen(false);
                  }}
                  onClose={() => setScopeOpen(false)}
                />
              )}
              {filterOpen && filterAnchor && (
                <MaterialFilterPopout
                  anchor={filterAnchor}
                  value={boardFilter}
                  options={BOARD_FILTERS}
                  surface="tasks"
                  onPick={(option) => {
                    pickFilter(option);
                    setFilterOpen(false);
                    if (option === "goals") setBirthOpen(null);
                  }}
                  onClose={() => setFilterOpen(false)}
                />
              )}
              {sortOpen && sortAnchor && (
                <SortPopout
                  anchor={sortAnchor}
                  label={t("sortBy")}
                  value={sort.key as (typeof BOARD_SORTS)[number]}
                  direction={sort.dir}
                  options={BOARD_SORTS.map((key) => ({
                    key,
                    label: sortName(key),
                  }))}
                  directions={directionChoices}
                  onPickKey={selectSortKey}
                  onPickDirection={setSortDirection}
                  onClose={() => setSortOpen(false)}
                  hook={{ "data-tasks-sort-panel": "" }}
                />
              )}
              {editingColumns && columns.ready && (
                <TaskColumns
                  board={board}
                  save={columns.edit}
                  close={() => setEditingColumns(false)}
                  busy={columns.saving}
                  failed={columns.failed}
                />
              )}
              {moving && columns.ready && (
                <MoveTaskColumn
                  title={moving.title}
                  current={columnFor(moving, board)}
                  lanes={laneMeta}
                  onMove={(target) => move(moving, target)}
                  onClose={() => setMoveId(null)}
                  busy={columns.saving}
                  failed={columns.failed}
                />
              )}
              {menu && (
                <ContextMenu
                  x={menu.x}
                  y={menu.y}
                  items={
                    columns.ready
                      ? [
                          { key: "column", label: tb("move"), onSelect: () => setMoveId(menu.note.id) },
                          ...cardMenuItems(menu.note),
                        ]
                      : cardMenuItems(menu.note)
                  }
                  onClose={() => setMenu(null)}
                />
              )}
            </>
          );
        }}
      </NoteDrawer>
      <NotesMindPage
        page="tasks"
        halves={DESK_ONLY}
        noteId={onDesk ? drawerNoteId : null}
        onNoteId={setDrawerNoteId}
      />
    </>
  );
}
export function TasksView() {
  const t = useT(APPS);
  return (
    <AppGate id="tasks" title={t("tasks")}>
      <TasksBody />
    </AppGate>
  );
}
